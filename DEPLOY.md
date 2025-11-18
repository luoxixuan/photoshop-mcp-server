# Photoshop MCP 服务器部署指南

本指南将帮助你完成 Photoshop MCP 服务器的部署和配置。

## 📋 前置要求

- ✅ Node.js 18 或更高版本
- ✅ Adobe Photoshop（支持 ExtendScript 的版本，通常 CS6 及以上）
- ✅ Windows 系统（当前实现针对 Windows）

## 🚀 部署步骤

### 步骤 1: 安装 Node.js 依赖

打开终端（PowerShell 或 CMD），进入项目目录并安装依赖：

```bash
cd G:\WorkSpace\MCP\photoshop-mcp-server
npm install
```

这将安装 `@modelcontextprotocol/sdk` 依赖包。

### 步骤 2: 确认 Photoshop 安装路径

找到你的 Photoshop 安装路径，通常位于：
- `C:\Program Files\Adobe\Adobe Photoshop 2024\Photoshop.exe`
- `C:\Program Files\Adobe\Adobe Photoshop 2023\Photoshop.exe`
- 或其他自定义安装位置

**记录下这个完整路径，后续配置需要用到。**

### 步骤 3: 配置 MCP 客户端（Cursor）

#### 3.1 找到 MCP 配置文件

Cursor 的 MCP 配置文件通常位于：
- **Windows**: `%APPDATA%\Cursor\User\globalStorage\saoudrizwan.claude-dev\settings\cline_mcp_settings.json`
- 或者: `%APPDATA%\Cursor\mcp.json`

如果文件不存在，需要创建它。

#### 3.2 编辑配置文件

打开配置文件，添加以下内容（如果文件已存在，在 `mcpServers` 对象中添加 `photoshop` 配置）：

```json
{
  "mcpServers": {
    "photoshop": {
      "command": "node",
      "args": [
        "G:\\WorkSpace\\MCP\\photoshop-mcp-server\\index.js"
      ],
      "env": {
        "PHOTOSHOP_PATH": "C:\\Program Files\\Adobe\\Adobe Photoshop 2024\\Photoshop.exe"
      },
      "description": "Photoshop MCP服务器 - 通过ExtendScript API控制Adobe Photoshop"
    }
  }
}
```

**重要提示：**
- 将 `args` 中的路径替换为你的实际项目路径
- 将 `env.PHOTOSHOP_PATH` 替换为你的 Photoshop 实际安装路径
- Windows 路径中的反斜杠需要转义（使用 `\\`）

#### 3.3 配置文件路径示例

**PowerShell 中打开配置文件：**
```powershell
# 方法1：使用环境变量
notepad "$env:APPDATA\Cursor\mcp.json"

# 方法2：直接路径
notepad "C:\Users\你的用户名\AppData\Roaming\Cursor\mcp.json"
```

**或者使用 VS Code/Cursor 打开：**
```powershell
code "$env:APPDATA\Cursor\mcp.json"
```

### 步骤 4: 重启 Cursor

完成配置后，**完全关闭并重新启动 Cursor**，让新的 MCP 服务器配置生效。

### 步骤 5: 验证部署

#### 5.1 检查 MCP 服务器是否加载

在 Cursor 中，你可以：
1. 查看 MCP 服务器状态（通常在设置或状态栏中）
2. 尝试在 AI 助手中使用 Photoshop 相关命令

#### 5.2 测试基本功能

在 Cursor 的 AI 助手中尝试以下命令：

```
在Photoshop中创建一个800x600的测试文档
```

如果成功，你应该：
- 看到 AI 助手的响应确认
- Photoshop 会自动打开并创建新文档

## 🔧 高级配置（可选）

### 方法 A: 使用环境变量（推荐）

如果你不想在配置文件中硬编码路径，可以使用环境变量：

**PowerShell（当前会话）：**
```powershell
$env:PHOTOSHOP_PATH = "C:\Program Files\Adobe\Adobe Photoshop 2024\Photoshop.exe"
```

**永久设置（系统环境变量）：**
1. 右键"此电脑" → "属性"
2. 点击"高级系统设置"
3. 点击"环境变量"
4. 在"用户变量"中添加：
   - 变量名：`PHOTOSHOP_PATH`
   - 变量值：你的 Photoshop 完整路径

### 方法 B: 使用文件通信桥接（更稳定）

如果直接执行 ExtendScript 遇到问题，可以使用文件通信方式：

1. **安装桥接脚本**
   - 将 `ps_bridge.jsx` 复制到 Photoshop 脚本目录：
     ```
     C:\Program Files\Adobe\Adobe Photoshop 2024\Presets\Scripts\
     ```
   - 或者放在任意位置，在 Photoshop 中手动运行一次

2. **修改桥接脚本路径**
   - 编辑 `ps_bridge.jsx`，修改 `COMM_DIR` 变量，指向项目的 `communication` 目录

3. **设置 Photoshop 事件监听器（可选）**
   - 在 Photoshop 中：编辑 > 首选项 > 脚本和事件管理器
   - 添加事件监听器，触发时自动运行 `ps_bridge.jsx`

## 🐛 故障排除

### 问题 1: MCP 服务器未加载

**症状：** Cursor 中看不到 Photoshop MCP 服务器

**解决方案：**
- ✅ 检查配置文件路径是否正确
- ✅ 检查 JSON 格式是否正确（使用 JSON 验证器）
- ✅ 确认 Node.js 已正确安装（运行 `node --version`）
- ✅ 确认项目路径和 Photoshop 路径都是正确的绝对路径
- ✅ 查看 Cursor 的日志/控制台输出，查找错误信息

### 问题 2: 找不到 Photoshop

**症状：** 执行命令时提示找不到 Photoshop

**解决方案：**
- ✅ 检查 `PHOTOSHOP_PATH` 环境变量或配置文件中的路径
- ✅ 确认路径中的反斜杠已正确转义（`\\`）
- ✅ 确认 Photoshop 可执行文件确实存在于该路径
- ✅ 尝试在代码中直接修改 `index.js` 第 52-53 行的默认路径

### 问题 3: 脚本执行失败或超时

**症状：** 命令执行后没有反应或超时

**解决方案：**
- ✅ 确保 Photoshop 已安装且支持 ExtendScript（CS6+）
- ✅ 确保 Photoshop 正在运行（某些操作需要）
- ✅ 检查是否有权限执行脚本
- ✅ 尝试使用方法 B（文件通信桥接）
- ✅ 增加超时时间（在 `index.js` 中修改 `timeout` 参数）

### 问题 4: 权限错误

**症状：** 提示无法创建文件或目录

**解决方案：**
- ✅ 确保对项目目录有读写权限
- ✅ 确保可以创建 `ps_scripts` 和 `communication` 目录
- ✅ 如果必要，以管理员身份运行 Cursor

### 问题 5: JSON 配置格式错误

**症状：** 配置文件无法解析

**解决方案：**
- ✅ 使用 JSON 验证器检查格式
- ✅ 确保所有字符串都用双引号
- ✅ 确保路径中的反斜杠已转义
- ✅ 确保没有尾随逗号

## 📝 配置文件完整示例

```json
{
  "mcpServers": {
    "photoshop": {
      "command": "node",
      "args": [
        "G:\\WorkSpace\\MCP\\photoshop-mcp-server\\index.js"
      ],
      "env": {
        "PHOTOSHOP_PATH": "C:\\Program Files\\Adobe\\Adobe Photoshop 2024\\Photoshop.exe"
      },
      "description": "Photoshop MCP服务器 - 通过ExtendScript API控制Adobe Photoshop"
    }
  }
}
```

## ✅ 部署检查清单

完成以下检查项，确保部署成功：

- [ ] Node.js 已安装（版本 18+）
- [ ] 已运行 `npm install` 安装依赖
- [ ] 已找到 Photoshop 安装路径
- [ ] 已创建/编辑 MCP 配置文件
- [ ] 配置文件中的路径已正确设置
- [ ] 已重启 Cursor
- [ ] 已测试基本功能（创建文档）

## 🎯 下一步

部署成功后，你可以：

1. **查看可用功能**：阅读 `README.md` 了解所有可用工具
2. **尝试不同命令**：
   - 创建文档
   - 打开图片
   - 操作图层
   - 应用滤镜
3. **自定义功能**：通过 `ps_execute_script` 执行自定义 ExtendScript

## 📚 相关文档

- `README.md` - 功能说明和使用指南
- `INSTALL.md` - 安装说明
- `mcp-config-example.json` - 配置示例

## 💡 提示

- 首次使用建议先测试简单的操作（如创建文档）
- 如果遇到问题，查看 Cursor 的控制台输出获取详细错误信息
- 某些操作可能需要 Photoshop 处于活动状态
- 建议在测试环境中充分验证后再用于生产环境

---

**需要帮助？** 如果遇到问题，请检查：
1. 所有路径是否正确
2. JSON 配置格式是否正确
3. Node.js 和 Photoshop 是否正常工作
4. Cursor 日志中的错误信息

