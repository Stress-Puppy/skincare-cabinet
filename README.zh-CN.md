# 瓶瓶罐罐管理局

[English](README.md) | **简体中文**

一个在本地运行的护肤品管理网站。正装和小样分区整理，产品资料、数量、购买成本、照片和日期都保存在当前浏览器里。

使用原生 JavaScript、CSS 和 Python 标准库，无需构建、云数据库、API Key 或下载 AI 模型。网站界面目前为简体中文。

## 界面预览

所有截图都使用**虚构的示例产品和品牌**，仅用于展示界面。实际应用首次打开时为空列表。

### 护肤台概览

查看使用中、未开封和即将到期的产品，并快速复制资料整理提示词。

![使用虚构产品的护肤台概览](docs/previews/overview.png)

### 浏览产品

在紧凑竖版卡片和横向卡片之间切换，支持搜索、筛选、排序和批量操作。

![使用虚构产品的产品列表](docs/previews/product-library.png)

### 录入与自定义

上传产品图片或提供图片链接，粘贴整理后的产品资料，还可以选择卡通图案及颜色。

![使用虚构信息的产品编辑页面](docs/previews/product-editor.png)

## 快速开始

安装 Python 3，克隆仓库后运行：

```sh
git clone https://github.com/Stress-Puppy/skincare-cabinet.git
cd skincare-cabinet
python3 serve.py --no-browser
```

在浏览器打开 [http://127.0.0.1:4173](http://127.0.0.1:4173)。服务只监听本机地址；请使用相同地址和浏览器访问已保存的产品。

macOS 也可双击仓库里的 `.command` 启动文件，启动后自行打开本地链接，不会自动弹出浏览器。

## 功能

- 正装和小样分区。
- 产品图片文件上传、图片直链读取，保存后可离线查看。
- 从 GPT 整理的文字或 JSON 单条或批量录入，保存前核对。
- 数量、单件成本、AUD/CNY 和获得来源图标。
- 包装有效期、开封后期限和年月精度。
- 卡片显示中文名称，详情保留完整中英文。
- 批量分类、小样标记和获得来源设置。
- 同款重复录入时，明确确认新增库存或保留原数量。
- 品牌独立页面、可选择和换色的卡通图案、横竖布局。
- JSON 备份导出和导入。

## 数据与隐私

仓库包含应用代码、界面插画、合成测试用例和虚构示例截图，不包含个人产品清单、购买记录、订单、个人产品照片、备份或个人资料修正脚本。

产品和上传的图片保存在当前浏览器的 IndexedDB 数据库 `skincare-cabinet` 中，不会把产品档案发送到 GitHub。读取图片链接时，本地 Python 服务会向图片来源发出请求。

品牌 Logo 为可选配置，`dist/brand-logos.json` 默认为空；没有 Logo 时显示品牌文字。可自行添加映射：

```json
{
  "Example Brand": {
    "src": "brand-logos/example.svg",
    "alt": "Example Brand"
  }
}
```

本地照片和准备批次目录已加入 Git 忽略规则。通用准备批次加载器只保留 `example` 占位键，不附带产品记录。

## 检查

Node.js 仅用于运行前端逻辑测试：

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -p 'test_*.py'
```

## 项目结构

| 路径 | 用途 |
| --- | --- |
| `dist/` | 前端页面、样式与模块 |
| `serve.py` | 本地 HTTP 服务器 |
| `remote_images.py` | 远程图片读取与验证 |
| `tests/` | 前端逻辑和图片服务测试 |
| `docs/previews/` | 使用虚构示例制作的截图 |

默认仅在本地运行，未配置线上部署。
