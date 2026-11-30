---
layout: post
title: "Install Shadowsocks/V2ray in Ubuntu/MacOS"
date:  2022-03-13 10:11:53 +0800
categories: Tech
---

最近我的xps 9360坏掉了，系统boot不起来，自己折腾了两个周，没有效果，又去dell官方指定维修点去
找原因，人家说是硬盘坏了，要换一块，我这里有个1TB的，1000块便宜给你。我寻思我这电脑还有1个月
就满4周岁了，整那么大的硬盘也没用，索性拒绝了。自己在京东下单了一块和原来一样大小的256GB的ssd，
又买了小米的螺丝刀套装，自己换了一下，这才把问题解决。然后，我把xps直接装成自己喜爱的ubuntu系统，
并买了[Just My Socks](https://justmysocks2.net/members/clientarea.php)，用于科学上网，这里
记录一下整个搭建的过程。

### Ubuntu 安装 shadowsocks

首先讲下shadowsocks的原理，装shadowsocks之前，我们的上网过程是客户端直接和服务器端
交流，如下图所示：
```
client <---> target
```

而装了shadowsocks之后，我们上网则是客户端发出的请求先发送给shadowsocks client，即ss-local程序，
再由它发送给shadowsocks server，即ssserver程序，最后再发送给target。接收信息的过程是发送信息的逆过程。
具体如下图所示：
```
client <---> ss-local <---> [encrypted] <---> ssserver <---> target
                ^                               ^
    shadowsocks client                  shadowsocks server
```

至于为什么这样就可以科学上网，举个例子你就明白了。比如说你想访问google，装shadowsocks之前，
你是直接发送http请求给google，因为GFW的限制，你的请求在到达google之前，就被拦截下来了。而
装上shadowsocks之后情况就不一样了。你的请求首先会由ss-local发送给ssserver，因为ssserver是
部署在国外的机器上，所以访问网站就不会受到GFW的限制，所以请求会被ssserver成功发送给google，
而google收到请求后，会回复ssserver，然后ssserver再转发给ss-local，最后你就可以收到回复了。

在原理清楚了之后，我们开始动手安装相应的软件。首先我们来安装shadowsocks：
```
sudo apt-get install shadowsocks-libev
```

然后我们来编辑shadowsocks的配置文件：
```
# sudo vim /etc/shadowsocks-libev/config.json

{
    "server":"server_ip",  // 安装ssserver机器的IP或域名
    "mode":"tcp_and_udp",  // 连接模式，这里选择的是tcp和udp
    "server_port":xxx,     // 安装ssserver机器的端口
    "local_port":xxx,      // ss-local监听的端口号，默认为1080
    "password":"xxx",      // ss-local和ssserver通信的密码
    "timeout":100,         // 超时设置
    "method":"aes-256-gcm" // ss-local和ssserver的通信加密方式
}
```

这里要提一嘴，因为我在配置文件中选择的是`aes-256-gcm`加密方式，所以有可能还需要
安装`libsodium-dev`：
```
sudo apt-get install libsodium-dev
```

对照着[Just My Socks 客户界面](https://justmysocks2.net/members/clientarea.php?action=productdetails&id=473570)
填写完配置文件后，就可以运行`ss-local`啦：
```
ss-local -c /etc/shadowsocks-libev/config.json
INFO: loading config from /etc/shadowsocks-libev/config.json
2022-03-13 10:29:23 INFO     loading libcrypto from libcrypto.so.1.1
2022-03-13 10:29:23 INFO     loading libsodium from libsodium.so.23
2022-03-13 10:29:23 INFO     starting local at 127.0.0.1:1080
... ...
```

这样还不可以科学上网，因为我们只是setup了ss-local，并没有让上网请求走这个代理。
所以，接下来，我们介绍两种走代理的方式，一种是全局代理（global proxy），另
一种则是PAC（Proxy Auto-Config）。

#### 全局代理

我们先来说全局代理。首先我们需要安装`privoxy`，它能够实现不同代理之间的切换，
我们可以使用它作为SOCKS代理和HTTP代理和HTTPS代理之间的桥梁，它能把所有的http
请求（包括终端执行的命令，浏览器等）转发给shadowsocks，像一个适配器一样。

原理图如下：
```
client <---> privoxy <---> ss-local <---> [encrypted] <---> ssserver <---> target
                              ^                               ^
                shadowsocks client                  shadowsocks server
```

安装privoxy的命令如下：
```
sudo apt-get install privoxy
```

然后我们打开privoxy的配置文件，在章节4.1. listen-address和5.1. forward加入下面的内容：
```
# sudo vim /etc/privoxy/config

... ...

# 4.1. listen-address
... ...
listen-address 127.0.0.1:8118
listen-address [::1]:8118

... ...

# 5.1. forward
... ...
forward-socks5t / 127.0.0.1:1080 .
```

修改完成之后，重启privoxy。
```
systemctl restart privoxy
```

如果你只需要在命令行中访问国外的资源，那么只需要执行下列命令即可：
```
export http_proxy=http://127.0.0.1:8118
export https_proxy=http://127.0.0.1:8118
```

可以get Google页面来判断是否设置成功：
```
curl www.google.com
```

如果你也想浏览器使用代理，那么可以配置系统网络代理，步骤是：
1. Settings -> Network -> Network Proxy -> Manual
2. 设置HTTP，HTTPS，FTP代理：

![global proxy setting](/assets/global_proxy.png)

再用浏览器访问google：

![access google in explorer](/assets/access_google_in_explorer.png)

这样就设置好了。

#### PAC

PAC是 Proxy Auto-Config 的首字母缩写，是一种网页浏览器技术，用于定义
浏览器该如何自动选择适当的代理服务器来访问一个网址。

当访问一个网址的时候，浏览器会根据PAC file中定义的访问规则，恰当的选择
代理服务器。对于科学上网来说，我们要做的就是制作一个这样的PAC file，
使得浏览器在访问被墙网站的时候走shadowsocks代理，而访问正常网站的时候
采用直连方式。访问过程如下图：
```

client <---> browser <---> local PAC file
                ^
                |<---------> target
                |              ^
                |              |
                |              |
                v              v
                ss-local <---> ssserver
```

在了解了原理之后，我们首先要制作这个PAC file。制作的过程需要两样东西，
一个是生成PAC file的工具，另一个则是被墙网站的列表。
首先我们来安装生成的工具GenPAC：
```
sudo pip install genpac
sudo pip install --upgrade genpac
```

被墙网站的列表已经有人帮我们收集好了，存放在[gfwlist/gfwlist](https://github.com/gfwlist/gfwlist)，
我们把它clone下来就好了：
```
git clone https://github.com/gfwlist/gfwlist
```

接着我们来生成自己的PAC file：
```
cd gfwlist

sudo genpac --pac-proxy="SOCKS5 127.0.0.1:1080" -o ~/.autoproxy.pac --gfwlist-local gfwlist.txt
```

然后，我们对系统网络进行设置：
1. Settings -> Network -> Network Proxy -> Automatic
2. 在Configuration URL一栏填写：file:///home/guosj/.autoproxy.pac

照理说，介绍到这里，PAC设置就应该结束了。但是，我发现Microsoft Edge已经移除了对于`file://`和`data:`协议的支持，只能使用`http://`协议。
也就是说，上述的`file:///home/guosj/.autoproxy.pac`内容人家浏览器是不认的，应该写成`http://...`。

因此，我们这里还要加上一个步骤，即用nginx实现对本地文件的http映射。nginx可以在本地起一个server，
server的资源可以通过http请求进行访问。也就是说，浏览器会通过http请求对本地的nginx server开放的
PAC file进行访问，然后再确定访问方式为直连还是走代理。
过程如下图：
```
client <---> browser <---> nginx server <---> local PAC file
                ^
                |<---------> target
                |              ^
                |              |
                |              |
                v              v
                ss-local <---> ssserver

```

还是一样，我们首先安装nginx：
```
sudo apt-get install nginx
```

然后修改默认配置文件，在`http { ... }`中加入：
```
# sudo vim /etc/nginx/nginx.conf

http {
... ...

	server{
		listen 80;  # 监听的端口
		server_name 127.0.0.1; # 服务器地址
		location /autoproxy.pac{ # PAC file path
			alias /home/guosj/.autoproxy.pac;
		}
	}

... ...
}

```

接着，我们启动nginx：
```
sudo nginx
```

最后，我们把系统网络设置的Configuration URL一栏写上`http://127.0.0.1/autoproxy.pac`：

![automatic proxy](/assets/automatic_proxy.png)

访问google进行测试：

![PAC mode google test](/assets/pac_mode_google_test.png)

#### 定位手段
如果发现网络不通了，可以按照下列手段先定位下。

##### 看下各服务的状态是否正常
```sh
sudo systemctl status shadowsocks.service # 查看 shadowsocks 的服务状态
sudo systemctl status privoxy.service # 查看 privoxy 的服务状态
```

##### 是否是域名暂时被禁了

用如下命令编辑下 config.json 文件：
```sh
sudo vim /etc/shadowsocks-libev/config.json
```

然后再重启服务：
```sh
sudo systemctl restart shadowsocks.service
sudo systemctl restart privoxy.service
```

##### 其他问题

尝试重启电脑解决 :)

### 安装 V2ray

#### Ubuntu
shadowsocks 的网速比较慢，渐渐地我产生了换成 [v2ray](https://github.com/v2fly/v2ray-core/releases/) 的想法。
在 Ubuntu 系统上安装也比较简单：
```
curl -LO https://github.com/v2fly/v2ray-core/releases/download/v5.36.0/v2ray-linux-64.zip
unzip v2ray-linux-64.zip -d v2ray
sudo cp v2ray/v2ray /usr/local/bin/v2ray # 拷贝二进制文件
sudo mkdir /usr/local/etc/v2ray
sudo cp -t /usr/local/etc/v2ray/ config.json  geoip.dat  geoip-only-cn-private.dat  geosite.dat vpoint_socks_vmess.json  vpoint_vmess_freedom.json　# 拷贝配置文件
sudo cp systemd/system/* /etc/systemd/system/　# 拷贝　system daemon 配置文件
```

修改配置文件 `/usr/local/etc/v2ray/config.json`，完整的配置文件如下：
```json
{
    "inbounds": [
        {
            "port": 1080, // SOCKS 代理端口，在浏览器中需配置代理并指向这个端口
            "listen": "127.0.0.1",
            "protocol": "socks",
            "settings": {
                "udp": true
            }
        }
    ],
    "outbounds": [
        {
            "protocol": "vmess",
            "tag": "proxy",  // 添加这个标签，匹配路由规则
            "settings": {
                "vnext": [
                    {
                        "address": "xxxx", // 隐藏一下，服务器地址，请修改为你自己的服务器 ip 或域名
                        "port": xxxx, // 隐藏一下，服务器端口
                        "users": [
                            {
                                "id": "xxxx" // 隐藏一下
                            }
                        ]
                    }
                ]
            }
        },
        {
            "protocol": "freedom",
            "tag": "direct"
        }
    ],
    "routing": { // 配置路由，实现国内不走代理
        "domainStrategy": "IPIfNonMatch",
        "rules": [
            {
                "type": "field",
                "outboundTag": "direct",
                "domain": [
                    "geosite:cn"
                ]
            },
            {
                "type": "field",
                "outboundTag": "direct",
                "ip": [
                    "geoip:cn",
                    "geoip:private"
                ]
            },
            {
                "type": "field",
                "outboundTag": "proxy",
                "domain": [
                    "geosite:geolocation-!cn"
                ]
            }
        ]
    }
}
```

启动并设置开机自启动：
```sh
sudo systemctl daemon-reload # 重新识别 /etc/systemd/system 目录下新增的文件
sudo systemctl start v2ray # 启动 v2ray 服务
sudo systemctl enable v2ray　# 设置开机自启动 v2ray 服务
```

#### MacOS
我于 2025/05/28 买了一台 MacMini（24 + 512），安装 V2ray 也耗了一些时间，这里记录下。

先下载最新的 [V2ray](https://github.com/v2fly/v2ray-core/releases/)：
```sh
curl -LO https://github.com/v2fly/v2ray-core/releases/download/v5.33.0/v2ray-macos-arm64-v8a.zip
unzip v2ray-macos-arm64-v8a.zip
```

接着填写好 `config.json` 文件，和 Ubuntu 上面的一样，然后在命令行中启动：
```sh
./v2ray run -c config.json
V2Ray 5.33.0 (V2Fly, a community-driven edition of V2Ray.) Custom (go1.24.3 darwin/arm64)
A unified platform for anti-censorship.
2025/06/01 15:42:49 [Warning] V2Ray 5.33.0 started
2025/06/01 15:42:51 [Warning] [1552976251] app/dispatcher: default route for tcp:alive.github.com:443

ALL_PROXY=socks5://127.0.0.1:1080 # 配置命令行代理
```

安装步骤和上面 Linux 一致：
```sh
sudo cp v2ray/v2ray /usr/local/bin/v2ray # 拷贝二进制文件
sudo mkdir /usr/local/etc/v2ray
sudo cp -t /usr/local/etc/v2ray/ config.json  geoip.dat  geoip-only-cn-private.dat  geosite.dat vpoint_socks_vmess.json  vpoint_vmess_freedom.json　# 拷贝配置文件
```

接下来，我们配置 v2ray 作为后台进程，每次开机自动运行（emmm……，尽管 mac-mini 通常都是一直运行的，但是还是加上这步比较好）

我们首先按照 apple 要求的格式创建文件 `~/Library/LaunchAgents/com.v2ray.v2ray.plist`：
```
# cat ~/Library/LaunchAgents/com.v2ray.v2ray.plist

<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
 "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
  <dict>
    <key>Label</key>
    <string>com.v2ray.v2ray</string>

    <key>ProgramArguments</key>
    <array>
      <string>/usr/local/bin/v2ray</string>
      <string>run</string>
      <string>-config</string>
      <string>/usr/local/etc/v2ray/config.json</string>
    </array>

    <key>RunAtLoad</key>
    <true/>

    <key>KeepAlive</key>
    <true/>

    <key>StandardErrorPath</key>
    <string>/tmp/v2ray.err</string>

    <key>StandardOutPath</key>
    <string>/tmp/v2ray.out</string>
  </dict>
</plist>
```

通过 `launchctl bootstrap/bootout` 去加卸载 v2ray 服务，这里的 `launchctl` 就相当于 Linux 系统中的 `systemctl`，用来管理后台进程和服务的控制工具：
```sh
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.v2ray.v2ray.plist # 加载 v2ray 服务
launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.v2ray.v2ray.plist # 卸载 v2ray 服务
```

最后查看 v2ray 的执行情况：
```sh
ps aux | grep -i v2ray

guosj-mac-mini   32570   0.0  1.1 416289952 268000   ??  S     5:13下午   0:12.64 /usr/local/bin/v2ray run -config /usr/local/etc/v2ray/config.json  # 这个就是我们启动的服务
guosj-mac-mini   38291   0.0  0.0 410724096   1472 s002  S+    9:39上午   0:00.00 grep -i v2ray
guosj-mac-mini   38289   0.0  0.0 410734160   2384 s002  S+    9:39上午   0:00.01 /bin/zsh -c (ps aux | grep -i v2ray)>/var/folders/64/72549wbd2y7bzyyn4nhhlt6r0000gn/T/vdg5H9k/174 2>&1
```

如果需要图形界面（Chrome / Edge / Safari）也走代理，光设环境变量是不够的——浏览器不读 `ALL_PROXY`，它读的是系统代理。推荐走配置里的 HTTP inbound（我这里开在 1081）：

```
browser <---> system proxy (HTTP 127.0.0.1:1081) <---> xray <---> server
```

如果 config.json 里只有 socks inbound，先补一个 http inbound：
```json
{
    "port": 1081,
    "listen": "127.0.0.1",
    "protocol": "http",
    "settings": {}
}
```

然后在系统设置里配置：网络 -> Wi-Fi -> 详细信息 -> 代理，打开「网页代理 (HTTP)」和「安全网页代理 (HTTPS)」，都填 `127.0.0.1` / `1081`。命令行等效操作：
```sh
sudo networksetup -setwebproxy "Wi-Fi" 127.0.0.1 1081
sudo networksetup -setsecurewebproxy "Wi-Fi" 127.0.0.1 1081
sudo networksetup -setwebproxystate "Wi-Fi" on
sudo networksetup -setsecurewebproxystate "Wi-Fi" on
```

关掉的话把最后两行的 `on` 改成 `off`。

为什么用 HTTP 而不是 SOCKS：走 HTTP 代理时，HTTPS 请求是以 `CONNECT 域名:443` 的形式交给代理的，域名由节点那边解析，本地不查 DNS；而 macOS 的 SOCKS 系统代理会让应用自己先解析域名，碰上被污染的域名照样连错。

另外注意，系统代理和代理进程是绑定的，代理一停浏览器就全断了，所以最好给代理配上开机自启。

至此，v2ray 的安装和配置已经正式完成了。

> 注意：这里用的 V2Fly v2ray 5.33.0 **不支持 REALITY**，如果节点是 VLESS + Reality，
> 请直接跳到后面的[《VLESS Reality 连接失败》](#vless-reality-连接失败)，换 Xray 内核。

### 定位手段

2026/07/26 号突然发现上不了外网了，折腾了一会，这里记录一下这个过程。

上不了外网大概率是因为配置文件的域名被封了，需要去[justmysocks 网站](https://justmysocks6.net/members/)拿一个新的域名下来，更新一下配置文件 `/usr/local/etc/v2ray/config.json`，步骤如下：

1. 先把服务停掉：`launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.v2ray.v2ray.plist`
2. 更新配置文件 `/usr/local/etc/v2ray/config.json` 中的域名
3. 再把服务起起来：`launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.v2ray.v2ray.plist`

#### VLESS Reality 连接失败

2026/11/30 号，Just My Socks 的节点列表里三台都换成了 VLESS + Reality（原来那台 Shadowsocks
标注「即将退役」），照着上文的思路改配置，结果怎么都连不上，日志报：

```
failed to decode response header > proxy/vless/encoding:
unexpected response version. Expecting 0 but actually 72
```

`72` 是 ASCII 的 `H`，意思是客户端读到的「VLESS 响应」其实是一个 HTTP 页面。排查过程值得记一笔。

**第一步：确认基础连通性**

```sh
nc -z <server_ip> 443                                   # TCP 通
nslookup <server_domain>                                # 域名解析正确，没被污染
openssl s_client -connect <server_ip>:443 -servername portal.citygrainla.com
```

`openssl` 能拿到伪装站点的正规证书（Let's Encrypt 签给 `portal.citygrainla.com`），说明服务器端的
Reality 是正常工作的，问题在客户端。

**第二步：抓客户端首包（关键）**

把配置里的 `address` 指向本地一个监听端口，看客户端到底发出去了什么：

```python
import socket
s = socket.socket()
s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
s.bind(('127.0.0.1', 14444))
s.listen(1)
c, _ = s.accept()
print(c.recv(64)[:16].hex())
```

输出：

```
00173c7e17f35241de93db543d920f12
```

`00` + UUID 的**明文**，这是 VLESS 的请求头。而正常的 Reality 连接，这里应该是 TLS ClientHello
（`16 03 01 ...`）。也就是说**客户端根本没做 TLS/Reality 握手，直接把明文发给了服务器**，
服务器那头的 TLS 端口不认，回了个 HTTP 错误页，客户端读到 `H` 就报了 `unexpected response version`。

**根因**：`/usr/local/bin/v2ray` 是 V2Fly 的 v2ray 5.33.0，它的 transport 里只有 `tls`、
`websocket`、`grpc`，**没有 reality 实现**（`strings` 里搜不到 `reality`、`shortId`、
`xtls-rprx-vision`）。配置里的 `"security": "reality"` 被静默忽略，于是明文直发。

这个坑阴险的地方在于：报错看起来特别像 public key / shortId 填错了，很容易花大把时间去
逐个试密钥，实际上怎么填都没用。

**解决**：换一个支持 Reality 的内核。Reality 是 Xray 先实现的，最稳的是直接用 Xray-core。
我 Mac 上装了 v2rayN.app，它自带 xray 内核（`Xray 25.5.16`），直接拿来用：

```sh
XRAY="$HOME/Library/Application Support/v2rayN/bin/xray/xray"
"$XRAY" run -c ~/Desktop/v2ray-config/config.json
```

VLESS Reality 的 outbound 大致长这样（三台节点共用同一套参数，只有 `address` 不同）：

```json
{
  "protocol": "vless",
  "tag": "proxy",
  "settings": {
    "vnext": [
      {
        "address": "c35s2.portablesubmarines.com",
        "port": 443,
        "users": [
          {
            "id": "<Service UUID>",
            "encryption": "none",
            "flow": "xtls-rprx-vision"
          }
        ]
      }
    ]
  },
  "streamSettings": {
    "network": "tcp",
    "security": "reality",
    "realitySettings": {
      "serverName": "portal.citygrainla.com",
      "fingerprint": "chrome",
      "publicKey": "<Public Key>",
      "shortId": "<Short ID>"
    }
  }
}
```

验证：

```sh
curl -sS --socks5-hostname 127.0.0.1:1080 https://api.ipify.org
107.182.187.46   # 出口 IP 变成节点 IP，说明代理生效
```

另外，之前用 launchd 配的开机自启也要一起改成指向 xray，否则开机起来的还是一个不支持
Reality 的 v2ray：

```xml
<key>ProgramArguments</key>
<array>
  <string>/Users/guosj-mac-mini/Library/Application Support/v2rayN/bin/xray/xray</string>
  <string>run</string>
  <string>-c</string>
  <string>/Users/guosj-mac-mini/Desktop/v2ray-config/config.json</string>
</array>
```

顺带把那个指向 `/usr/local/bin/v2ray`、一直失败重启的旧服务也清掉了：

```sh
launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.v2ray.v2ray.plist
sudo launchctl bootout system/com.v2ray.v2ray
sudo rm /Library/LaunchDaemons/com.v2ray.v2ray.plist
```

**一句话总结**：看到 `unexpected response version ... actually 72`，先抓包确认客户端有没有发出
TLS，再怀疑密钥；V2Fly 的 v2ray 不等于 Xray，Reality 这种新协议还是得用 xray 内核。

以上。
