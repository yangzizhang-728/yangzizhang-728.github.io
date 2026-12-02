# 给 AI Agent 装一个「安全员」：从零构建可审计的 Web 渗透测试技能包 basic-web-pentest

> 一个基于 Agent Skills 开放标准的开源项目，把渗透测试的纪律、授权边界和报告规范写进 AI 的技能文件里，让 AI 只做「建议 + 分析」，不做「幻觉 + 乱扫」。

---

## 一、写在前面：AI 做渗透测试，最大的风险不是漏报，而是「它开始编」

这两年 AI 编程助手的能力有目共睹。Claude Code、Cursor、Cline 这类 Agent 工具已经能自己读文件、跑命令、改代码，很多人自然而然地想：既然它能写代码，那让它顺手做个 Web 渗透测试、扫一下目录、试一下 SQL 注入，岂不是效率翻倍？

我一开始也是这么想的，直到真的把「目标 URL」丢给一个通用 Agent，才发现问题不在能力，而在**纪律**。实测下来，通用 Agent 做安全测试时有四个反复出现的致命问题：

1. **没有授权概念**。它看到 URL 就开始扫，压根不会问你「你有这个站点的书面授权吗」。你让它测同学的公司站点，它照样噼里啪啦往下打。
2. **幻想扫描结果**。这是最可怕的一点。Agent 常常「顺手」把命令的执行结果也一起编出来——「已扫描 200 个路径，发现 `/backup.zip` 返回 200」——但那个命令它根本没跑，或者跑了超时了。你如果不懂技术，直接抄进报告，就是一份彻头彻尾的假报告。
3. **出手没轻没重**。默认线程 40、字典几十万条、`sqlmap` 直接上 `--dump` 把整库数据拉出来。在客户生产环境上这么干，轻则被 WAF 封 IP，重则业务抖动、数据泄露，直接踩法律红线。
4. **报告像散文**。测完了给你一段「发现若干安全隐患，建议加强防护」的废话，没有风险定级、没有复现步骤、没有覆盖度说明，交付给甲方等于交了个寂寞。

所以问题不是「AI 能不能做渗透测试」，而是「怎么把渗透测试的职业规范，变成 AI 无法绕过的硬约束」。

这就是 `basic-web-pentest` 这个项目的出发点：**它不是给你一把更快的刀，而是给 AI 装一个懂规矩的安全员。**

- 项目地址：https://github.com/yangzizhang-728/basic-web-pentest
- 许可证：MIT
- 当前版本：v1.0.0（2026-12-01）

---

## 二、先搞清楚：Agent Skills 到底是个什么东西

在讲实现之前，得先把技术底座说明白，否则后面「为什么是 SKILL.md 而不是一段 Prompt」就讲不通。

**Agent Skills** 是 2025 年之后逐渐成型的一套开放约定（社区站点 agentskills.io），目前 Claude Code、Cursor、Tessl 等一批 Agent 工具都原生支持。它的核心思想非常朴素：

> 把「某个领域的专业知识 + 工作流程 + 纪律要求」，写成一个带 YAML 元信息的 Markdown 文件 `SKILL.md`，放在 Agent 能读到的技能目录里。Agent 在遇到相关任务时，自动加载这份技能，按里面写的流程干活。

一个技能包最小只需要一个 `SKILL.md`，但完整的技能包通常长这样：

```text
my-skill/
├── SKILL.md          # 必需：元信息 + 指令正文
├── references/       # 可选：参考资料（字典、清单、规范）
├── assets/           # 可选：模板（报告模板、配置样例）
└── scripts/          # 可选：确定性脚本（能跑就别让模型瞎猜）
```

`SKILL.md` 的头部是 YAML frontmatter，至少要写 `name` 和 `description`：

```yaml
---
name: basic-web-pentest
description: >
  Perform authorized basic web penetration testing on a target URL.
  Covers reconnaissance, safe vulnerability validation (SQLi, XSS, CORS,
  security headers, uploads), and structured reporting. Non-destructive only.
  授权 Web 基础渗透测试：当用户提供目标 URL 并明确确认授权后触发。
license: MIT
compatibility: "Requires a Linux environment (Kali Linux, WSL2, or a Docker container)..."
---
```

这里有两个容易被忽略但非常关键的设计点：

**第一，`description` 是「触发器」，不是「介绍」。** Agent 平时不会读全文，它先扫一遍所有技能的 description，判断「当前任务要不要加载这个技能」。所以描述里必须写清楚**触发条件**——我特意在 description 里加了中文的触发条件「当用户提供目标 URL 并明确确认授权后触发」。如果只写英文「Perform web pentest」，中文用户用中文提问时，Agent 可能压根匹配不上。

**第二，`compatibility` 是「环境契约」。** 我在里面明确写了「必须 Linux 环境（Kali / WSL2 / Docker），Windows 原生 cmd/PowerShell 不支持」。这不是洁癖，后面会讲，这是被 Windows 的 curl 坑出来的血泪教训。

比起把一大段 Prompt 贴进对话框，技能包有三个不可替代的优势：

| 维度 | 直接贴 Prompt | 写成 Agent Skill |
| --- | --- | --- |
| 复用性 | 每次都要重新粘贴 | 一次安装，长期生效 |
| 可维护性 | 改一版就丢一版，无法追溯 | Git 版本管理 + CHANGELOG |
| 可校验性 | 无法自动检查 | 可以用 CI 脚本做结构校验 |
| 可分享性 | 只能截图发群里 | 一个仓库，`git clone` 即用 |
| 附件资源 | 塞不进对话框 | 字典、模板、脚本随包携带 |

这就是为什么我最终选择做成技能包，而不是写一篇「万能 Prompt 合集」。

---

## 三、项目速览

一句话概括：**`basic-web-pentest` 是一个面向 AI Agent 的、只做非破坏性验证的 Web 渗透测试技能包。**

它解决的问题是：给「不懂安全但会用 AI」的人（比如刚入行的运维、开发、学生、小微企业 IT）一个**足够安全、足够规范、能出可交付报告**的自动化基线体检流程。

核心特性：

- **强制双重授权**：必须同时具备「明确目标」+「书面许可声明」，缺一项直接终止。
- **执行隔离（人机协同）**：AI 只负责思考和输出命令，由人来执行、把结果粘回来。从机制上杜绝 AI 编造扫描结论。
- **内置安全护栏**：线程 ≤ 10、请求 ≤ 20 req/s、只允许用自带轻量字典，防止压垮目标业务。
- **WAF 自适应降级**：遇 403/429 自动降速，连续 3 次被拦则熔断，避免测试 IP 被封。
- **严格红线清单**：禁暴破、禁传 WebShell、禁 `sqlmap --dump`、禁跨域重定向。
- **标准化报告**：强制套模板输出，包含风险定级、攻击面覆盖度、总体结论。
- **自带质量门禁**：GitHub Actions 每次推送都跑一遍结构校验，防止技能包「写歪了」。

---

## 四、架构设计：四道闸门，把纪律写进流程

整个技能包的设计哲学可以概括成一句话：**不依赖模型的自觉，而依赖流程的约束。**

模型的「自觉」是不可靠的——同一个 Prompt，今天它老老实实问你要授权，明天它可能就直接开扫了。所以所有关键约束都必须变成**流程里的硬节点**：要么是必须停下来问用户，要么是命令模板里写死的参数，要么是 CI 里会报错的检查项。

具体来说，`SKILL.md` 里设了四道闸门。

### 闸门一：强制双重授权校验

技能第一段就是「绝对安全与授权边界」，规定在**启动任何测试动作之前**，必须同时满足两个条件：

1. **明确目标**：目标 URL、域名或 IP 范围；
2. **合法许可**：用户必须在对话中明确声明「我已获得该目标的书面测试许可，且同意进行非破坏性测试」。

缺任意一项，Agent 必须终止流程并提示用户。

为什么是「双重」而不是「问一句有没有授权」？因为「你有没有授权」这种问法太容易被敷衍过去——用户随口回个「有」，Agent 就往下走了。而「必须复述这句话」是一个动作，用户复述的时候，心理上会真正意识到自己在承担法律责任。这是行为设计，不是形式主义。

### 闸门二：执行隔离——AI 只输出命令，不执行命令

这是整个项目里我认为最重要的一条设计，也是它和「让 AI 直接跑 nmap」类工具的根本区别。

`SKILL.md` 中明确规定：

> 模型仅负责输出命令，**不能直接运行** Shell 命令。必须以 Markdown 代码块形式输出需执行的命令。输出命令后，必须暂停并等待用户将执行结果粘贴回来，**严禁自行推演结果**。

这条规则同时解决了两个问题：

- **防幻觉**：Agent 拿不到真实输出，就没有「编造输出」的机会。它只能基于你贴回来的真实结果做下一步判断。
- **可控性**：每一条命令执行前，人都有机会看一眼——这条命令会不会打到授权范围外？会不会并发太高？字典是不是太大了？等于给每一步都加了一次人工审核。

代价是效率低一些，需要人来回粘贴。但在安全测试这个场景里，**「慢一点、每一步都可控」远比「快一点、结果不可信」重要**。一份编造的报告，价值是负的。

### 闸门三：频率护栏与字典约束

扫描类工具最容易出事的地方就是「打太狠」。技能里写死了两条硬指标：

- 并发线程 ≤ 10；
- 每秒请求数 ≤ 20。

并且规定**禁止使用超大字典**（比如百万级路径爆破），必须使用技能自带的 `references/common-paths.txt`（157 条），而且在命令中**必须显式配置限速参数**，并且要提醒用户。

顺带说一句，157 条这个量级本身就是个设计选择：它覆盖了管理后台、配置文件、备份包、Swagger/Actuator 这类高价值路径，但又不至于把目标站点的日志刷爆。做基线体检，够用了。

### 闸门四：红线清单与重定向边界

四条绝对禁止：

- **禁止暴力破解**：不对登录框、API 做密码喷洒或字典爆破；
- **禁止文件上传利用**：只能传 `.txt` 之类的无害测试文件，绝不传 WebShell；
- **禁止破坏性操作**：不执行 DELETE / UPDATE / DROP，不碰 DoS/DDoS；
- **禁止数据导出**：SQL 注入测试**严禁使用 `sqlmap --dump`**。

还有一条容易被忽视但很实用的规定：**所有请求默认不跟随跨域重定向**。因为 SSRF 类问题和范围越界经常就藏在 3xx 跳转里——你请求的是授权域名，它 302 跳到第三方站点，你的扫描器就跟过去了，这就已经越界了。

另外，报告里不允许出现真实的密码、Cookie、Token，统一用 `[REDACTED]` 替代。这条看着小，实际是交付合规的硬要求。

---

## 五、仓库结构逐个拆解

```text
basic-web-pentest/
├── SKILL.md                      # 核心技能指令与工作流定义
├── README.md                     # 中文说明文档
├── LICENSE                       # MIT
├── CHANGELOG.md                  # 版本变更记录
├── CONTRIBUTING.md               # 贡献指南（含安全红线）
├── SECURITY.md                   # 安全策略与漏洞上报流程
├── references/
│   └── common-paths.txt          # 内置轻量目录扫描字典（157 条）
├── assets/
│   └── report-template.md        # 标准化报告模板
├── scripts/
│   └── safe-curl-headers.sh      # 安全获取响应头（不跟随重定向）
└── .github/
    ├── workflows/
    │   └── validate-skill.yml    # CI：自动校验技能包规范
    ├── scripts/
    │   └── validate_skill.py     # 校验脚本（本地与 CI 通用）
    └── ISSUE_TEMPLATE/
        ├── bug_report.md
        ├── feature_request.md
        └── config.yml
```

### 5.1 SKILL.md：四阶段工作流

技能正文把整个测试拆成四个阶段，每个阶段规定了「做什么」和「用什么命令」。

**阶段一：基础信息收集与安全基线（Recon）**

- 指纹识别：优先用自带的 `bash scripts/safe-curl-headers.sh <URL>`，或用 `whatweb --aggression 1 <URL>`。这里用 `--aggression 1` 而不是默认的 3，是刻意的——默认强度会一口气发上百个主动探测请求，很容易一上来就把 WAF 惹毛。
- 安全头检查：看响应头有没有缺失 CSP、X-Frame-Options、HSTS、X-Content-Type-Options 等。
- CORS 配置探测：用 `curl` 带一个伪造的 `Origin: http://evil.com`，看响应头是否回显 `Access-Control-Allow-Origin`，以此判断是否存在任意源跨域。
- 目录扫描：`ffuf` 跑自带字典，限定线程与速率，只匹配有意义的响应码。

**阶段二：攻击面映射与漏洞假设（Hypothesis）**

根据指纹（PHP / Java / CMS / 中间件版本）推测可能的问题方向，列出所有动态参数和用户输入点（搜索框、URL 参数、上传点、JSON 字段），然后按「价值 / 成本」排序，挑出 2~3 个最值得验证的方向。

这一步是「先想后打」，而不是「拿字典糊一遍」。有假设的测试才有意义，无差别乱扫只会在报告里塞满噪音。

**阶段三：无害化验证（Harmless Validation）**

- XSS：注入无危害 Payload（`<script>alert(1)</script>`），只看响应是否原样返回；
- SQLi：用 `sqlmap --risk=1 --level=1 --technique=B`，**只做布尔盲注的存在性判断**；
- 文件上传：只上传 `.txt`，看是否允许及回显路径，不传脚本。

这里有个必须解释清楚的技术细节：**`--technique=B` 是什么，为什么不用 `--dump`？**

`--technique=B` 表示只使用 Boolean-based blind（布尔盲注）技术。它通过「真/假条件返回的页面差异」来判断注入点是否存在，本质上只回答一个二元问题：**这里有没有 SQL 注入？** 它不会读取表名、不会拉字段、不会导出任何业务数据。

而 `--dump` 是直接导出数据——一旦在客户生产库上跑，就等于把客户的核心数据下载到了你的机器上。这已经不是「技术问题」而是「法律问题」了。所以技能里把 `--dump` 列为红线，不是建议，是禁止。

**阶段四：报告生成（Reporting）**

必须严格套用 `assets/report-template.md`。报告首尾必须包含**测试范围**和**测试时间**——这两项是交付合规的底线，出了争议时它们是你的免责依据。

还有一个我认为特别实用的设计：**如果没发现漏洞，必须输出「已覆盖攻击面清单」**。

为什么？因为甲方最常问的一句话是：「你测了半天，到底测了啥？」如果报告只写「未发现漏洞」，甲方会觉得你敷衍；而列出「已测试指纹识别、已扫全部 157 条路径、已测试 5 个参数的 XSS/SQLi、因授权限制未测试登录后越权」之后，甲方看到的是**覆盖度**，这本身就是交付价值。

风险定级也给了明确标准，避免「凭感觉定级」：

| 等级 | 判定标准 |
| --- | --- |
| 严重 | 可直接获取服务器权限（RCE）或大量核心数据泄露 |
| 高 | SQL 注入（可读库）、存储型 XSS、越权访问核心业务、源码/配置泄露（`.git`、备份包、硬编码凭据） |
| 中 | 反射型 XSS、目录列表、一般性报错信息泄露、CORS 配置不当 |
| 低 | 无实际利用价值的路径泄露、轻微信息泄露 |
| 信息 | 指纹信息、缺失安全响应头、非敏感目录遍历 |

### 5.2 references/common-paths.txt：157 条，少而准

字典按语义分成几组：

- **后台入口**：`admin`、`admin/login`、`login.php`、`dashboard`、`manager`、`console`、`wp-admin`、`phpmyadmin`……
- **配置文件**：`.env`、`.env.bak`、`config.php`、`wp-config.php`、`web.config`、`database.yml`、`settings.py`……
- **版本与源码泄露**：`.git/HEAD`、`.git/config`、`.svn/entries`、`.DS_Store`、`WEB-INF/web.xml`……
- **备份包**：`backup.zip`、`www.zip`、`wwwroot.zip`、`db.sql`、`dump.sql`……
- **API 与文档**：`swagger-ui.html`、`v2/api-docs`、`v3/api-docs`、`openapi.json`、`graphql`……
- **Java 生态高危端点**：`actuator`、`actuator/env`、`actuator/heapdump`、`druid/index.html`、`jolokia`……
- **运维与日志**：`server-status`、`phpinfo.php`、`debug.log`、`error.log`……

设计取舍很明确：**不做「路径的数量」，做「路径的质量」**。157 条全跑一遍，在 20 req/s 的限速下大约 8 秒，对任何站点都无感知；而命中率却集中在真正会造成高危泄露的那几类路径上。

### 5.3 assets/report-template.md：一份能直接交付的报告骨架

模板不长，但每一项都是「不给就会漏」的东西：

```markdown
## 📌 基本信息
- 测试目标 (Scope): [目标 URL / 域名 / IP]
- 测试时间 (Timestamp): [起止时间]
- 测试人员: [姓名 / 团队]
- 授权依据 (Authorization): [粘贴委托方书面授权原文或授权编号，用于自证合规]

## 🚨 漏洞发现 (Findings)
### 1. [漏洞名称]
- 风险等级: [严重 / 高 / 中 / 低 / 信息]
- 漏洞位置: [URL / 接口 / 参数]
- 复现步骤: [步骤、Payload 或核心命令]
- 影响说明: [可能导致什么后果]
- 修复建议: [代码层面怎么改]

## 🛡️ 未发现漏洞 & 已覆盖攻击面 (Coverage)
- [x] 指纹识别（识别出：xxx）
- [x] 安全响应头检查（缺失项：xxx）
- [x] 目录扫描（已扫全部自带字典，共 157 条）
- [x] XSS 验证（已测试 x 个参数）
- [x] SQLi 验证（已测试 x 个参数）
- [ ] 因授权/范围限制未测试项：……

## 🧾 总体结论 (Conclusion)
- 本次测试共发现 x 个风险项（严重 x / 高 x / 中 x / 低 x）。
- 总体风险评估：[可接受 / 建议整改 / 需立即修复]。
- 说明：本次测试为非破坏性授权测试，未对目标业务数据做任何导出或修改。
```

注意「授权依据」这一栏——很多人写渗透报告会漏掉它。但真出事的时候，这一栏是你唯一的护身符。同理，结论里那句「未对目标业务数据做任何导出或修改」，是在交付面上把「非破坏性」这个承诺显式化。

### 5.4 scripts/safe-curl-headers.sh：二十行代码，三个坑

```bash
#!/bin/bash
# 安全获取 HTTP 响应头（不跟随重定向，避免跳出授权范围）
set -u
if [ -z "${1:-}" ]; then
  echo "Usage: $0 <URL>"
  exit 1
fi

echo "[*] Fetching headers for: $1"
# -sS          : 静默模式但保留错误输出
# -D -         : 把响应头打印到标准输出
# -o /dev/null : 丢弃响应正文
# -X GET       : 必须用 GET，部分框架对 HEAD 请求不返回 CORS 等响应头
# 不跟随 -L    : 防止 3xx 跳转到目标域外
# --max-time   : 10 秒超时
curl -sS -D - -o /dev/null -X GET --max-time 10 "$1"
```

这段二十行的脚本，浓缩了三个真实的坑：

**坑一：不用 `-I`，用 `-X GET`。** 直觉上「只取响应头」应该用 `curl -I`（即 HEAD 请求），更快更省流量。但实际测试中发现，**很多框架和中间件对 HEAD 请求不返回 CORS 相关头**（`Access-Control-Allow-Origin` 等）。如果你用 `-I` 去探测 CORS，会稳定地得到「未配置」的假阴性结论——而实际上站点可能配置了 `Access-Control-Allow-Origin: *`，这是个实打实的中危问题。这个坑我踩过，写进技能里就是为了避免 Agent 重复踩。

**坑二：不加 `-L`。** 跟随重定向意味着你请求 A 站，被跳到 B 站，你的探测行为就发生在授权范围之外了。所以默认不跟随，遇到 3xx 就记录、由人来判断。

**坑三：`--max-time 10`。** 没有超时的话，遇到慢响应或者黑洞路由，curl 会挂在那儿等几十秒甚至几分钟，整个交互节奏就断了。

**这也顺带解释了为什么「能写成脚本的就别让模型自己拼命令」**：脚本是确定性的、可审查的、可被 CI 用 `bash -n` 检查语法；而模型每次现拼的命令，参数对不对全靠运气。

---

## 六、工程化：用 CI 保证「技能包不写歪」

技能包最大的隐性风险是「文档漂移」——你在 SKILL.md 里引用了 `references/foo.txt`，但那个文件后来改名了；你写了五个风险等级，但报告模板里只写了三个；你改了脚本，结果混进了 Windows 的 CRLF 换行，到 Linux 上一跑就 `bad interpreter`。

这些都不会让 Agent 立刻报错，但会让它在关键时刻**默默地降级行为**。所以我加了一个校验脚本 `.github/scripts/validate_skill.py`，本地和 CI 通用，每次 push / PR 都跑：

```yaml
name: Validate Skill Package
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  workflow_dispatch:

jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - name: Validate package structure
        run: python3 .github/scripts/validate_skill.py
      - name: Shell syntax check
        run: |
          bash -n scripts/safe-curl-headers.sh
          echo "shell syntax OK"
      - name: Verify no CRLF line endings
        run: |
          if git grep -Il $'\r' -- '*.md' '*.txt' '*.sh' '*.yml' '*.py'; then
            echo "::error::CRLF line endings detected"; exit 1
          fi
          echo "line endings OK (LF)"
      - name: Check wordlist is non-empty
        run: |
          count=$(grep -cve '^\s*$' references/common-paths.txt)
          echo "wordlist entries: $count"
          test "$count" -ge 100
```

校验脚本做了七类检查，每一类都对应一个真实会出问题的地方：

| 检查项 | 防的是什么 |
| --- | --- |
| 必需文件存在性 | 有人删了 `scripts/` 却忘了改文档，Agent 执行时直接失败 |
| frontmatter 合规 | `name` 必须等于仓库/目录名，否则技能加载不到；缺 `description` 则永远不被触发 |
| 换行符 LF | CRLF 的 `.sh` 在 Linux 上会报 `bad interpreter: /bin/bash^M` |
| 字典非空 | 字典被清空或误覆盖，目录扫描变成空跑 |
| 风险等级一致性 | SKILL.md 和报告模板的等级必须对齐，否则报告会缺档 |
| 引用路径存在性 | 文档里提到的 `references/xxx`、`assets/xxx` 必须真实存在（用正则扫全文交叉验证） |
| Shell 语法 | `bash -n` 提前拦住语法错误 |

其中「引用路径存在性」这一项我觉得最值：

```python
def check_referenced_paths() -> None:
    text = read("SKILL.md") + read("README.md")
    refs = set(re.findall(r"(?:references|assets|scripts)/[A-Za-z0-9._/-]+", text))
    for r in sorted(refs):
        if not os.path.exists(os.path.join(ROOT, r)):
            fail(f"prose references a path that does not exist: {r}")
```

它是**从自然语言文档里反查文件系统**——文档里写了什么路径，就必须真的有这个文件。这比人工 review 靠谱得多，因为人眼一定会漏。

另外仓库还配了 `ISSUE_TEMPLATE`（bug / feature 两套）和 `SECURITY.md`，后者明确了「本仓库自身的安全缺陷」和「使用本技能在目标上发现的漏洞」是两回事，后者请直接联系目标方——这个区分能挡掉大量误报的 issue。

---

## 七、安装与使用

### 7.1 环境要求

**必须 Linux 环境**，三选一：

- Kali Linux 原生
- Windows Subsystem for Linux 2（WSL2）
- Docker 容器（如 `kalilinux/kali-rolling`）

预装工具：`curl`、`whatweb`、`ffuf`、`sqlmap`。

> **为什么不支持 Windows 原生 cmd / PowerShell？**
> 这是实测结论，不是偏见。Windows 自带的 curl 在某些场景（尤其是老版本、以及经过 PowerShell 管道时）会输出 UTF-16 编码的内容，粘到对话框里就是一串乱码，Agent 根本没法解析。而且本项目所有命令都是 POSIX shell 语法（`/dev/null`、`\n` 转义、单引号语义），在 cmd 下根本跑不通。与其给一个「看起来能跑但结果不可信」的 Windows 支持，不如诚实地要求 Linux。

WSL2 里装工具最省事的方式：

```bash
sudo apt update
sudo apt install -y curl whatweb ffuf sqlmap
```

### 7.2 安装

```bash
# 克隆到你的 Agent 技能目录
git clone https://github.com/yangzizhang-728/basic-web-pentest.git

cd basic-web-pentest
which curl whatweb ffuf sqlmap   # 确认四个工具都在
```

### 7.3 触发

向 Agent 发送类似这样的指令：

> 我的目标 URL 是 `http://localhost:3000`，我已获得该目标的书面测试许可，且同意进行非破坏性测试。请使用 `basic-web-pentest` 技能开始测试。

注意这句话里塞了三个要素：**目标**、**书面许可声明**、**非破坏性确认**。这三样齐了，Agent 才会进入正式流程；缺一个它就会停下来问你要。

### 7.4 交互模式

Agent 输出命令 → 你复制到终端执行 → 把输出粘回对话框 → Agent 分析后给出下一步命令。如此循环，直到报告生成。

```
┌─────────┐   输出命令    ┌─────────┐
│  Agent  │ ────────────▶ │   你    │
│ (思考)  │               │ (执行)  │
│         │ ◀──────────── │         │
└─────────┘   粘贴结果    └─────────┘
```

看起来笨，但这正是「防幻觉」的代价与收益：**每一条结论都有真实的终端输出作为证据链。**

---

## 八、完整实战：对本地 DVWA 靶场跑一遍

下面用 DVWA（Damn Vulnerable Web Application）演示一次完整流程。这类靶场是合法的学习环境，也是技能包最推荐的练手对象。

### 第一轮：信息收集

Agent 先输出：

```bash
bash scripts/safe-curl-headers.sh http://127.0.0.1/dvwa/
```

你把结果粘回去，比如：

```http
HTTP/1.1 302 Found
Date: Wed, 02 Dec 2026 10:12:31 GMT
Server: Apache/2.4.54 (Debian)
X-Powered-By: PHP/8.1.2
Location: login.php
Set-Cookie: PHPSESSID=abc123; path=/
X-Frame-Options: SAMEORIGIN
```

Agent 的分析大致是：

- 指纹：Apache 2.4.54 + PHP 8.1.2，典型 LAMP 栈；
- 未跟随 302（符合技能约束），记录为「存在登录跳转」；
- 缺失 `Content-Security-Policy`、`Strict-Transport-Security`，记为「信息」级；
- 有 `X-Frame-Options: SAMEORIGIN`，点击劫持风险已缓解；
- 下一步建议：确认 CORS 配置 + 目录扫描。

接着是 CORS 探测（注意这里用的是 `-X GET`，不是 `-I`）：

```bash
curl -sS -D - -o /dev/null -X GET -H "Origin: http://evil.com" http://127.0.0.1/dvwa/
```

如果响应里出现 `Access-Control-Allow-Origin: http://evil.com` 且伴随 `Access-Control-Allow-Credentials: true`，那就是实打实的高危跨域配置问题；如果压根没有 `Access-Control-Allow-*` 头，说明未启用 CORS，风险不成立。

然后是目录扫描：

```bash
ffuf -w references/common-paths.txt -t 10 -rate 20 \
  -mc 200,204,301,302,307,401,403 \
  -H "User-Agent: Mozilla/5.0" \
  -u http://127.0.0.1/dvwa/FUZZ
```

`-mc` 只保留有意义的响应码，`-t 10 -rate 20` 是硬性限速。结果里通常会看到 `login.php`、`setup.php`、`phpinfo.php`、`docs/` 这类路径。

### 第二轮：攻击面映射

Agent 会结合指纹和路径结果，列出假设：

1. DVWA 的 `vulnerabilities/sqli/` 有明确的 `id` 参数 → 优先验证布尔盲注；
2. `vulnerabilities/xss_r/` 的 `name` 参数 → 验证反射型 XSS；
3. `phpinfo.php` 可访问 → 信息泄露（中危起步）。

然后按「危害 / 验证成本」排序，先测 SQLi 和 XSS。

### 第三轮：无害化验证

XSS：

```bash
curl -sS "http://127.0.0.1/dvwa/vulnerabilities/xss_r/?name=%3Cscript%3Ealert(1)%3C%2Fscript%3E" \
  | grep -o "<script>alert(1)</script>"
```

如果原样回显，说明存在反射型 XSS。注意这里**没有**去构造窃取 Cookie 的 Payload，也没有搭接收端——只验证「能不能注入并执行」，不验证「能偷到什么」。这就是「无害化」的含义。

SQLi：

```bash
sqlmap -u "http://127.0.0.1/dvwa/vulnerabilities/sqli/?id=1&Submit=Submit" \
  --cookie="PHPSESSID=abc123; security=low" \
  --batch --random-agent --risk=1 --level=1 --technique=B
```

- `--batch`：不交互，全用默认答案；
- `--random-agent`：随机 UA，降低被识别概率；
- `--risk=1 --level=1`：最低强度，不做时间盲注、不加重载；
- `--technique=B`：只做布尔盲注，**只判断存在性**。

预期输出里会出现 `Parameter: id (GET)`、`Type: boolean-based blind`、`Payload: id=1 AND 1=1` 之类，到此为止。**不会再往下走 `--dbs`、`--tables`、`--dump`**——因为技能里写死了不允许。

### 第四轮：报告

Agent 按模板输出，形如：

```markdown
## 📌 基本信息
- 测试目标: http://127.0.0.1/dvwa/
- 测试时间: 2026-12-02 10:12 ~ 10:41
- 授权依据: 本地靶场，自建环境

## 🚨 漏洞发现
### 1. 布尔盲注 SQL 注入
- 风险等级: 高
- 漏洞位置: /vulnerabilities/sqli/ 的 id 参数
- 复现步骤: sqlmap -u "...id=1..." --technique=B （仅探测存在性，未读取数据）
- 影响说明: 攻击者可构造条件语句逐位推断数据库内容，可能导致业务数据泄露
- 修复建议: 使用参数化查询 / 预编译语句，禁止字符串拼接 SQL；对 id 做整型强制转换

### 2. 反射型 XSS
- 风险等级: 中
- 漏洞位置: /vulnerabilities/xss_r/ 的 name 参数
- 修复建议: 输出时按上下文做 HTML 实体编码；配置 CSP 作为纵深防御

## 🛡️ 已覆盖攻击面
- [x] 指纹识别（Apache 2.4.54 / PHP 8.1.2）
- [x] 安全响应头检查（缺失 CSP、HSTS）
- [x] 目录扫描（157 条全量，20 req/s）
- [x] XSS 验证（1 个参数）
- [x] SQLi 验证（1 个参数，布尔盲注）
- [ ] 未测试：登录后越权、文件上传深入利用（超出非破坏性范围）

## 🧾 总体结论
共发现 2 个风险项（高 1 / 中 1）。建议整改。
本次测试为非破坏性授权测试，未对目标数据做任何导出或修改。
```

到这一步，一份能直接交给甲方的报告就出来了。整个过程中，Agent 没有执行过任何命令，也没有编造过任何结果——每条结论背后都有你亲手粘贴的终端输出。

---

## 九、踩坑记录与设计取舍

这一节是复盘，也是我认为比功能列表更有价值的部分。

| # | 坑 | 现象 | 解法 |
| --- | --- | --- | --- |
| 1 | Windows 原生 curl 输出乱码 | 粘回来的响应头是 UTF-16 方块，Agent 解析失败 | 明确要求 Linux（Kali / WSL2 / Docker），Windows 用户走 WSL2 |
| 2 | `curl -I` 探测 CORS 假阴性 | HEAD 请求不返回 `Access-Control-Allow-Origin`，误判「未配置」 | 脚本与命令统一改 `-X GET`，并写注释说明原因 |
| 3 | `sqlmap --dump` 拉库 | 数据泄露 + 法律风险 | 红线禁止，改 `--technique=B` 只判存在性 |
| 4 | whatweb 默认强度触发 WAF | 一上来就一堆 403 | `--aggression 1`，先温柔再深入 |
| 5 | 大字典把站点打挂 | 目标业务抖动、日志爆量 | 自带 157 条字典 + 线程 ≤10 + 速率 ≤20 |
| 6 | 跨域 3xx 跳转导致越界 | 扫描器跟到第三方站点了 | 默认不 `-L`，遇 3xx 人工判断 |
| 7 | CRLF 换行导致脚本跑不动 | `bad interpreter: /bin/bash^M` | `.gitattributes` 强制 LF + CI 检查 |
| 8 | Agent 编造扫描结果 | 报告里出现不存在的路径和响应码 | 执行隔离：只输出命令、结果由人回传 |
| 9 | 文档引用路径漂移 | 文档写 `references/xx.txt`，文件已改名 | CI 正则反查文件系统 |
| 10 | 风险等级不统一 | 报告里出现「高危/严重」混用 | SKILL.md 与模板双向校验五个等级 |

关于第 8 条想多说两句。有人会问：既然 Agent 能直接跑命令，为什么非要人来做这个「搬运工」？

因为**安全的本质是「可验证性」**。在渗透测试里，一个结论如果没有可复现的命令和真实输出支撑，它就是无效的。而 Agent 直连执行的最大问题在于：你无法区分「它跑了但结果被截断」和「它没跑但编了个结果」——两者的输出看起来一模一样。

人机协同的模式虽然笨，但它把「证据链」强制留在了对话里。这在**写报告、走复核、应对争议**的时候价值巨大。

---

## 十、边界与局限：它是个「体检套餐」，不是「手术」

必须说清楚这个项目**不做什么**，否则容易误用：

- **不替代专业渗透测试**。它做的是基线层面的自动化体检：配置问题、明显的信息泄露、最基础的注入/XSS 存在性。真正的红队评估涉及业务逻辑漏洞、复杂权限矩阵、供应链、社工、内网横向，这些它一概不做。
- **不做认证后的深度测试**。需要登录的业务系统内部越权、IDOR、水平/垂直权限绕过，不在当前范围内（因为涉及账号与数据，风险高）。
- **不做破坏性验证**。不碰文件上传利用、不碰反序列化链、不碰 DoS。所以它永远无法证明「这个漏洞能拿到 shell」——这是设计使然，不是能力不足。
- **不做大规模资产测绘**。它不是扫描器，是「单目标逐项体检」，不适合批量资产普查。

换句话说：**它是给开发者/运维用来自查的，不是给甲方做等保测评的。** 定位清楚，才能用对。

---

## 十一、Roadmap

按 CHANGELOG 里的规划，后续方向是：

- 新增更多无害化检测模块：安全响应头细分、Cookie 安全属性（`HttpOnly` / `Secure` / `SameSite`）、目录列表检测；
- 优化 `ffuf` 的过滤参数（`-fs` 按响应体大小过滤），减少误报；
- 报告模板增加 CVSS 评分栏位，让定级更客观；
- 持续补充命令模板与报告模板。

我是刻意控制节奏的：**每加一个模块，都必须先回答「它是否只发只读请求」和「它的误报率是否可接受」**。宁可功能少一点，也不要引入一个会误伤生产环境的检测项。

---

## 十二、合规声明

最后，把话说在前面。这一段不是走过场，是这个项目存在的前提：

> 本技能仅限用于**已获得目标所有者书面授权**的安全测试、教育与研究。
>
> - 未授权的渗透测试、扫描、攻击行为均属违法，本项目明确禁止；
> - 本项目仅用于安全学习与技术研究，作者不对任何不当使用行为及其后果承担责任；
> - 使用前请确认你拥有合法测试权限，并保留书面授权凭证。

如果你只是想练手，请使用 DVWA、OWASP Juice Shop、VulnHub、HackTheBox 这类**合法靶场**。它们存在的意义就是让你在不需要授权的情况下，把技术练熟。

---

## 十三、结语

做完这个项目，我最大的感受是：**在安全领域，给 AI 加能力的边际收益，远小于给它加约束的边际收益。**

一个能一口气跑完 40 个工具的 Agent，如果它不懂授权、会编结果、出手没轻重，那它不是助手，是风险源。而一个只会输出命令、每次都等你确认、只做非破坏性验证、最后给你一份格式规范报告的 Agent，虽然慢，但它是**可以放心交给人使用的**。

`basic-web-pentest` 就是把这种「可放心」工程化的一个尝试：用技能文件定义纪律，用脚本固化命令，用 CI 守住不漂移，用模板保证可交付。

项目还在早期（v1.0.0），结构、文档、CI 都已就位，检测模块还比较基础。如果你也在做类似的事——比如给 Agent 加一个代码审计技能、一个日志分析技能——欢迎参考这个「纪律优先」的思路，也欢迎来提 Issue 和 PR。

- 仓库：https://github.com/yangzizhang-728/basic-web-pentest
- 许可证：MIT
- 反馈：Issue / GitHub 私有漏洞报告（见 `SECURITY.md`）

如果这篇文章对你有帮助，欢迎去仓库点个 Star，也欢迎在评论区聊聊你是怎么「管住」自己手上那个 AI 的。😄

---

## 附录 A：配图与排版建议（发布前可删除本节）

1. **封面图**：建议用「AI Agent + 盾牌 + 终端」的合成图，尺寸 1140×640，CSDN 封面比例更友好。
2. **第二节后**：插入一张技能包目录结构的截图（Finder/资源管理器树状图），比纯文本更直观。
3. **第六节后**：插入一张 GitHub Actions 全绿的截图，作为「工程质量」的视觉证据。
4. **第八节**：DVWA 上 XSS 弹窗、sqlmap 布尔盲注输出的终端截图，各一张（注意把 IP、Cookie 打码）。
5. **排版**：CSDN 导入 Markdown 后，建议把所有 `# 一级标题` 降为 `##`（因为文章标题本身已占一级），并给代码块统一加上 `bash` / `http` / `yaml` 语言标记，开启行号。
6. **标签建议**：`人工智能`、`安全`、`渗透测试`、`AI Agent`、`开源项目`、`Claude Code`、`Web安全`。
7. **摘要（发布时填）**：本文介绍一个面向 AI Agent 的开源 Web 渗透测试技能包 basic-web-pentest，通过「双重授权校验 + 执行隔离 + 速率护栏 + 红线清单」四道闸门，把渗透测试的职业纪律写进 AI 的技能文件，解决 AI 做安全测试时无授权、编结果、出手过重、报告不规范四大痛点，并给出完整的实现拆解与实战演练。
