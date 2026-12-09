# Sub2API × New API：把订阅制 AI 账号做成自己的 API 中转站

> 手上有一批 Claude、GPT、Gemini 的订阅账号，单机用很浪费，多设备协作又互相踢下线——这是很多人做「中转站」的起点。这篇记录把两件事拼起来：用 Sub2API 把订阅额度变成标准 API Key，再用 New API 把这堆 Key 收进一个统一网关，对外只暴露一个地址、一套令牌、一份账单。全程内网 Ubuntu 实测跑通。

> 本文仅记录自有账号、自有服务器上的技术验证，不涉及任何未授权访问。把订阅额度对外转售通常违反上游服务条款，账号被封、服务中断的风险自负；对公众提供生成式 AI 服务还需要备案、内容安全、实名与日志留存等合规义务。

---

## 一、为什么要两层，而不是一层

先把两个项目各自的定位说清楚，后面的每个配置项才有落点。

**Sub2API**（[Wei-Shaw/sub2api](https://github.com/Wei-Shaw/sub2api)）解决的是「订阅账号怎么变成 API」：它把 Claude、OpenAI、Gemini、Grok 这类**订阅制产品**的额度，通过平台生成的 API Key 对外提供，自己做鉴权、计费、负载均衡和请求转发。它管的是一个**账号池**——OAuth 订阅账号或 API Key 账号都能挂进去，带粘性会话、按用户/按账号的并发限制、请求与 token 的速率限制，还有 token 级成本核算和自助充值。

**New API**（[QuantumNous/new-api](https://github.com/QuantumNous/new-api)）是 One API 的延续分支，解决的是「多个上游怎么收口成一个出口」：渠道管理、模型路由、分组与令牌权限、额度与计费、调用日志，一个后台全管。它对 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages、Gemini 四套协议做互转（RelayKit 模块），所以不管上游是什么协议，客户端只认一个 base_url 就行。

两者的分工大致是这样：

| 层 | 角色 | 管什么 | 面向谁 |
| --- | --- | --- | --- |
| Sub2API | 上游账号池 | 订阅额度 → API Key、账号调度、并发/限速、上游真实成本 | 管理员自己 |
| New API | 统一网关 | 多上游聚合、协议适配、令牌与分组额度、计费、日志 | 使用者/团队 |

所以链路是三层：客户端 → New API → Sub2API → 官方上游。Sub2API 在这套架构里只是 New API 的**一条渠道**，这才是关键——它随时可以被官方 Key、Azure、其他中转并联或替换掉，而客户端那边一行配置都不用改。

如果只用 Sub2API 一层，会缺什么：

1. **出口不唯一**：换上游就得改每个客户端；一层网关后只改渠道。
2. **没有聚合与故障转移**：Sub2API 挂了就是全站挂，挂到 New API 后面可以配多渠道路由、优先级、权重、失败重试。
3. **协议受上游约束**：Sub2API 暴露的协议取决于账号类型，New API 能做协议转换。
4. **没有按人分账**：New API 的令牌可以按人、按分组给额度和限速，日志按调用查得出来是谁在烧钱。
5. **管理面暴露风险**：Sub2API 后台里存的是账号池凭据，它永远不应该对着公网。

![Sub2API 项目主页](/sub2api-newapi-relay/fig01.png)

![New API 项目主页](/sub2api-newapi-relay/fig02.png)

## 二、整体架构与请求链路

下图是本次要落地的整体流程：左侧客户端，中间 New API，右侧 Sub2API 与上游账号池。

![整体流程图](/sub2api-newapi-relay/fig03.png)

一次请求走完的样子：

```text
客户端 (Pi / Claude Code / Cursor)
        │  Authorization: Bearer <new-api 令牌>
        ▼
┌───────────────────────────────────────────┐
│ New API :3000                             │
│  1. 令牌鉴权 + 分组校验                    │
│  2. 按分组选渠道（优先级 / 权重 / 重试）   │
│  3. 协议转换（OpenAI ⇄ Anthropic ⇄ Gemini）│
│  4. 计费、写调用日志                       │
└───────────────────────────────────────────┘
        │  Authorization: Bearer <sub2api 密钥>
        ▼
┌───────────────────────────────────────────┐
│ Sub2API :8080                             │
│  1. 密钥鉴权 + 分组解析                    │
│  2. 在分组内选账号（粘性会话 / 并发 / 限速）│
│  3. OAuth 账号换 access_token 或直转 API Key│
│  4. token 级用量与成本记账                 │
└───────────────────────────────────────────┘
        │
        ▼
官方上游（Claude / GPT / Gemini 订阅服务）
```

一次调用被记两笔账：Sub2API 记「我花了多少上游成本」，New API 记「这个用户该扣多少额度」。两边都是独立钱包，这一点后面会单独讲。

## 三、环境准备

本次实例在一台内网 Ubuntu 上跑，Docker 起两个服务，端口分配：

| 服务 | 地址 | 说明 |
| --- | --- | --- |
| Sub2API | `http://192.168.125.125:8080` | 管理后台 + API 出口 |
| New API | `http://<内网IP>:3000` | 统一网关，默认 3000 |

两个项目都给了官方部署方式，这里只列最小可用路径，细节看官方文档。

New API 单容器（SQLite，够用于验证；生产换 PostgreSQL）：

```bash
docker run --name new-api -d --restart always \
  -p 3000:3000 \
  -e TZ=Asia/Shanghai \
  -v /data/new-api:/data \
  calciumion/new-api:latest
```

首次访问 `http://<内网IP>:3000` 会跳到初始化页，设好管理员账号密码即可登录。

Sub2API 走仓库自带的 compose：

```bash
git clone https://github.com/Wei-Shaw/sub2api.git
cd sub2api/deploy
cp .env.example .env
chmod 600 .env          # .env 里有数据库密码等敏感项
vim .env                # 改密码、端口等
docker compose up -d
```

两个容器如果在同一台机器上，**务必让它们处在同一个 Docker 网络**（或者干脆写同一个 compose），后面填 base_url 时就能用服务名互访，而不是绕一圈公网 IP。

## 四、第一步：Sub2API 侧——分组 / 账号 / 密钥

顺序是固定的：**先建分组，再建账号，最后生成密钥**。反过来做会发现密钥生成时选不到分组，或者账号挂不进分组。

### 4.1 建分组

分组是使用者与账号之间的那一层归类，决定了「这组 Key 能用哪些账号、按什么倍率算」。本次要做 OpenAI 系，所以分组的服务商选 OpenAI。

![Sub2API 后台：分组与账号管理入口](/sub2api-newapi-relay/fig04.png)

### 4.2 建账号

账号是真正的上游凭据。填三类东西：

| 字段 | 填什么 | 注意 |
| --- | --- | --- |
| 服务商 / 平台 | 与分组保持一致 | **不一致就关联不上，账号不会被调度** |
| 凭据 | OAuth 授权 或 上游 API Key | OAuth 账号要留意 token 过期与刷新 |
| Base URL | 上游接口地址 | 第三方中转就填它的地址，官方账号留默认 |
| 模型列表 | 这个账号支持哪些模型名 | 名字要原样，后面 New API 渠道里要用同样的字符串 |

![Sub2API 新建账号：服务商、模型、Base URL 与 Key](/sub2api-newapi-relay/fig05.png)

这里有个必须记住的硬约束：**创建账号时选的服务商，要和分组的服务商对应**，否则两者关联不起来——密钥能生成，请求进来却调度不到账号，表现为「有 Key 但没响应」。

### 4.3 生成 API 密钥

密钥是给 New API 用的凭据，生成时必须**选中对应的分组**。

![Sub2API 生成 API 密钥并选择分组](/sub2api-newapi-relay/fig06.png)

拿到形如 `sk-xxxxxxxx` 的 key 后，先别急着去 New API，在服务器上自测一发，把问题挡在这一层：

```bash
curl -s http://192.168.125.125:8080/v1/chat/completions \
  -H "Authorization: Bearer sk-你的sub2api密钥" \
  -H "Content-Type: application/json" \
  -d '{"model":"gpt-4o-mini","messages":[{"role":"user","content":"ping"}],"max_tokens":8}'
```

返回正常就说明「密钥 → 分组 → 账号 → 上游」这条链路是通的。这一步没过，后面 New API 里的测试一定失败，别在那里瞎调。

## 五、第二步：New API 侧——渠道 / 模型 / 令牌

### 5.1 添加渠道

进「渠道 → 添加渠道」，类型选与 Sub2API 侧一致的服务商。本次 Sub2API 分组是 OpenAI 系，所以渠道类型选 OpenAI；如果列表里没有你要的那一类，OpenAI 类型支持自定义，只要 base_url、key、模型三者对得上就能通。

![New API 添加渠道](/sub2api-newapi-relay/fig07.png)

三个字段这样填：

| 字段 | 值 |
| --- | --- |
| 代理地址 / Base URL | Sub2API 的地址，例如 `http://192.168.125.125:8080` |
| 密钥 | 4.3 步在 Sub2API 生成的那把 Key |
| 模型 | 与 Sub2API 账号里配置的模型名一致，多个用逗号分隔 |

![New API 渠道编辑：Base URL 指向 Sub2API，密钥用 Sub2API 的 Key](/sub2api-newapi-relay/fig09.png)

关于 base_url 要不要带 `/v1`：New API 的 OpenAI 类型渠道会自己拼协议路径，通常填到根地址（`http://ip:8080`）即可；如果测试报 404 且日志里的路径长成了 `/v1/v1/chat/completions`，说明多写了一层 `/v1`，去掉再试。反过来报 `/chat/completions not found` 就把 `/v1` 补上。两种写法都试一次，比猜快。

### 5.2 模型与价格：测试失败的头号原因

New API 的「测试」不是一个纯连通性 ping，它要按模型发一次真实请求，所以有两个前提：

1. **Sub2API 那边要有余额**——账号或分组的额度是 0，上游直接拒；
2. **渠道里给模型配好价格**——价格没配，New API 不知道这次调用该扣多少，测试同样过不去。

价格按自己的想法配就行，自用阶段重点是「有个非零值」，别纠结倍率精度。

![New API 渠道测试：模型与价格配好后再点测试](/sub2api-newapi-relay/fig08.png)

### 5.3 生成令牌

渠道通了，再到「令牌」里建一把给使用者用的 Key，**分组要和渠道的分组一致**，否则这把令牌永远选不到这条渠道。

![New API 生成令牌并配置分组](/sub2api-newapi-relay/fig10.png)

到这里，对外出口就有了：`http://<内网IP>:3000` + 这把 New API 令牌。Sub2API 的地址和密钥从此只存在于 New API 的渠道配置里。

## 六、第三步：客户端接入

以 Pi 为例（任何 OpenAI 兼容客户端同理），只需要两项：

```text
URL / Base URL : http://<内网IP>:3000/v1
API Key        : sk-<New API 令牌>
Model          : 与渠道模型列表里一致的模型名
```

![客户端配置：Base URL 指向 New API，Key 用 New API 令牌](/sub2api-newapi-relay/fig11.png)

![补齐模型名等参数](/sub2api-newapi-relay/fig12.png)

其他常见客户端的对应关系：

| 客户端 | Base URL | 走的协议 |
| --- | --- | --- |
| Pi / OpenAI SDK / Cline | `http://ip:3000/v1` | OpenAI Chat Completions |
| Cursor | `http://ip:3000/v1` | OpenAI Chat Completions |
| Codex CLI | `http://ip:3000/v1` | OpenAI Responses |
| Claude Code | `http://ip:3000`（`ANTHROPIC_BASE_URL`） | Anthropic Messages |

能不能用，取决于渠道类型和 New API 的协议转换路径——上游是 OpenAI 系账号、客户端要求 Anthropic 协议时，靠的是 RelayKit 那一层互转，部分工具专属字段（cache、thinking 之类）不保证等价映射。

配完发一句测试请求，有正常流式输出就说明整条链路闭环了。

![客户端测试：正常返回](/sub2api-newapi-relay/fig13.png)

## 七、回到面板看账

最后回后台对一下账，验证「钱确实是从该走的地方扣的」：

![New API 后台：调用日志与用量统计](/sub2api-newapi-relay/fig14.png)

查账看两个地方就够：

- **New API 的日志/用量**：谁、什么时候、用了哪个模型、花了多少额度；
- **Sub2API 的账号用量与成本**：这一批请求在上游实际折算了多少。

两边的数字不可能相等（各自倍率不同），但趋势要一致；如果 New API 有调用记录而 Sub2API 一点用量都没有，说明流量没走到 Sub2API，回去查渠道的分组和 base_url。

## 八、踩坑清单

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 密钥正常但请求无响应/无可用账号 | 账号与分组的服务商不一致 | 建账号时服务商必须与分组同值 |
| 404，路径里出现 `/v1/v1/chat/completions` | base_url 多写了一层 `/v1` | 填到根地址 |
| 404，提示 `chat/completions` 不存在 | base_url 少写了 `/v1` | 补上 `/v1` |
| 测试报模型不存在/无可用渠道 | 渠道模型列表没填或模型名不一致 | 两边模型名逐字对齐，必要时用模型重定向 |
| 测试报余额不足 | Sub2API 账号或分组没额度 | 充值/调额度后再测 |
| 测试报价格未配置 | 渠道里没给该模型配价格 | 配一个非零价格 |
| 令牌调不通，但换成渠道测试能通 | 令牌分组与渠道分组不同 | 两者设成同一分组 |
| 容器之间互相访问超时 | base_url 写了 `127.0.0.1` | 用服务名或内网 IP，容器内的 127.0.0.1 是它自己 |
| 客户端走 https 报证书错 | 内网只有 http，客户端强制 TLS | 反代加证书，或客户端放开 http |
| 两边余额对不上就以为漏单 | 两套独立钱包 | Sub2API 记上游成本，New API 记用户额度，本就不同源 |

## 九、安全与合规

这套东西跑起来很爽，但它天然是个「凭据放大器」：Sub2API 后面挂着的是真实订阅账号，New API 后面挂着的是全部对外额度。落地时至少守这几条：

1. **Sub2API 管理面永不暴露公网**。绑内网、或用防火墙只放行 New API 所在主机。后台一旦被登录，等于账号池被白拿。
2. **`.env` 权限 600**，数据库密码、密钥不进公开仓库；compose 里别把管理端口映射到 `0.0.0.0`。
3. **令牌按人发、按需给额度**。不要全站共用一把 New API 令牌，出问题查不到人，也没法单独停。
4. **限速与并发要设**。Sub2API 侧按账号设并发，New API 侧按令牌设速率，两级都要有，否则一个脚本就能把账号打到风控。
5. **订阅账号的性质要认清**。OAuth 类账号对外分发通常违反上游 ToS，封号是常态而非意外，别把业务架在上面。
6. **对外提供服务就有合规义务**。备案/许可、内容安全、实名、日志留存、税务，一项都不能漏——这也是 New API 官方 README 反复强调的一点。

## 十、小结

这套架构真正有价值的地方不是「能白嫖多少额度」，而是三层解耦：

- **凭据层**（Sub2API）：账号、OAuth、并发，全部收在一个永不对外的后台里；
- **网关层**（New API）：协议、路由、额度、日志，对外只有一个地址；
- **客户端层**：只认一个 base_url 一把 key，上游怎么换都无感。

配置顺序记住一句话就够了：**Sub2API 先分组后账号再密钥，New API 先渠道后模型再令牌，两边的分组名和服务商必须对齐**。剩下的失败，九成能在「余额、价格、模型名、base_url」这四个词里找到答案。
