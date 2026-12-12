# API 密钥与文档读写

本分支自行实现了 API 密钥（上游把它列为付费功能）。代码在
`apps/server/src/core/api-key`，不依赖企业版目录。

## 密钥是什么

- 密钥是一串 JWT，放在请求头里使用：`Authorization: Bearer <密钥>`。
- **密钥的权限等于创建它的那个用户**：它能访问的空间和页面与该用户相同，不是匿名公开接口。
- 创建时选权限范围：
  - **只读**：只能调用读取类接口。
  - **读写**：可以创建和修改内容。
- 有效期默认 90 天，最长 1 年。吊销后立即失效；创建者被停用或删除后密钥失效。
- 密钥只在创建时显示一次，服务端不保存明文。

## 创建密钥

设置 → API 密钥 → 创建 API 密钥。填名称、选范围和有效期，创建后立即复制。

成员可以创建自己的密钥；管理员能看到并吊销工作空间里所有人的密钥。

管理接口只能由登录会话调用（密钥本身不能创建、查看或吊销密钥）：

| 接口 | 作用 |
| --- | --- |
| `POST /api/api-keys/create` | 创建。参数 `name`、`scope`（`read` 或 `write`）、`expiresInDays`（1–365）。返回的 `token` 只出现这一次 |
| `POST /api/api-keys` | 列出密钥（不含令牌） |
| `POST /api/api-keys/revoke` | 吊销。参数 `apiKeyId` |

## 调用方式

所有接口都是 `POST`，请求体为 JSON，成功时返回 `{ "data": ..., "success": true }`。

```bash
KEY='粘贴你的密钥'
BASE='https://wiki.example.com'
```

### 列出空间

```bash
curl -s -X POST "$BASE/api/spaces" \
  -H "Authorization: Bearer $KEY" \
  -H 'Content-Type: application/json' \
  -d '{}'
```

返回 `data.items`，其中每项有 `id`、`name`、`slug`。

### 逐层下钻页面树

用只读密钥即可。`hasChildren` 表示这一页下面还有子页面：

```bash
# 1. 某个空间的顶层页面
curl -s -X POST "$BASE/api/pages/sidebar-pages" \
  -H "Authorization: Bearer $KEY" \
  -H 'Content-Type: application/json' \
  -d '{"spaceId": "空间 ID", "limit": 100}'

# 2. 某一页的直接子页面（传 pageId，不再传 spaceId）
curl -s -X POST "$BASE/api/pages/sidebar-pages" \
  -H "Authorization: Bearer $KEY" \
  -H 'Content-Type: application/json' \
  -d '{"pageId": "页面 ID", "limit": 100}'
```

每项包含 `id`、`slugId`、`title`、`parentPageId`、`hasChildren`、`isBase`。
`limit` 默认 20、最大 100；`data.meta.hasNextPage` 为真时，把 `data.meta.nextCursor` 作为 `cursor` 再查一次。

拿到 `id` 后用下面的"读取页面"取正文。几个辅助接口：

| 接口 | 作用 |
| --- | --- |
| `POST /api/pages/breadcrumbs` | 某一页的路径，从根到它 |
| `POST /api/pages/backlinks` | 引用了这一页的页面 |
| `POST /api/pages/labels` | 这一页的标签 |
| `POST /api/pages/history` | 历史版本 |
| `POST /api/pages/trash` | 回收站里的页面 |

多维表格页面的正文是空的，数据要用 `POST /api/bases/info` 读。

### 读取页面

```bash
curl -s -X POST "$BASE/api/pages/info" \
  -H "Authorization: Bearer $KEY" \
  -H 'Content-Type: application/json' \
  -d '{"pageId": "页面 ID", "format": "markdown"}'
```

`format` 可选 `markdown`、`html`、`json`（默认，返回编辑器用的 ProseMirror 结构）。

### 创建页面

```bash
curl -s -X POST "$BASE/api/pages/create" \
  -H "Authorization: Bearer $KEY" \
  -H 'Content-Type: application/json' \
  -d '{
    "spaceId": "空间 ID",
    "title": "由脚本创建",
    "content": "# 标题\n\n正文",
    "format": "markdown"
  }'
```

加 `parentPageId` 可以创建为子页面。返回 `data.id` 和 `data.slugId`。

### 更新页面

```bash
curl -s -X POST "$BASE/api/pages/update" \
  -H "Authorization: Bearer $KEY" \
  -H 'Content-Type: application/json' \
  -d '{
    "pageId": "页面 ID",
    "content": "追加的一段",
    "format": "markdown",
    "operation": "append"
  }'
```

`operation` 在带 `content` 时必填：`append`（追加）、`prepend`（前置）、`replace`（替换全文）。
只改标题时传 `title` 即可。

### 搜索

```bash
curl -s -X POST "$BASE/api/search" \
  -H "Authorization: Bearer $KEY" \
  -H 'Content-Type: application/json' \
  -d '{"query": "关键词", "limit": 10}'
```

### 读取多维表格

```bash
curl -s -X POST "$BASE/api/bases/info" \
  -H "Authorization: Bearer $KEY" \
  -H 'Content-Type: application/json' \
  -d '{"pageId": "多维表格页面 ID"}'
```

返回字段（`properties`）、记录（`rows`）和视图（`views`）。写记录用
`POST /api/bases/rows/create`、`POST /api/bases/rows/update`（需要读写密钥）。

## 密钥不能做的事

以下接口只接受浏览器登录会话，带密钥调用会返回 403：

- 创建、查看、吊销 API 密钥
- `POST /api/auth/collab-token`（协作令牌）
- `POST /api/sessions`、`/api/sessions/revoke`、`/api/sessions/revoke-all`（登录会话）
- `POST /api/users/update`（账号资料）

## 错误码

| 状态码 | 含义 |
| --- | --- |
| 401 | 没有密钥、密钥无效、已吊销、已过期，或创建者已停用 |
| 403 | 只读密钥调用了写入接口；或密钥调用了仅限会话的接口 |
| 404 | 页面、空间或密钥不存在 |

## 安全建议

- 只读用途就建只读密钥。
- 密钥等同于账号权限，不要提交到代码仓库；泄露后立即吊销。
- 自动化脚本可以配一个专门的成员账号，只给它需要的空间权限。
- 修改 `APP_SECRET` 会让所有已签发的密钥同时失效。
