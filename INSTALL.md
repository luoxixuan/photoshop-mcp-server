# Photoshop MCP服务器安装指南

## 快速开始

### 方法一：直接执行ExtendScript（简单但可能不稳定）

1. **安装Node.js依赖**
   ```bash
   cd photoshop-mcp-server
   npm install
   ```

2. **配置Photoshop路径**
   
   编辑 `index.js`，找到这一行：
   ```javascript
   const psPath = process.env.PHOTOSHOP_PATH || 
     'C:\\Program Files\\Adobe\\Adobe Photoshop 2024\\Photoshop.exe';
   ```
   
   修改为你的Photoshop安装路径。

3. **配置MCP客户端**
   
   在 `%APPDATA%\Cursor\mcp.json` 或 `~/.cursor/mcp.json` 中添加：
   ```json
   {
     "mcpServers": {
       "photoshop": {
         "command": "node",
         "args": [
           "完整路径/photoshop-mcp-server/index.js"
         ],
         "env": {
           "PHOTOSHOP_PATH": "你的Photoshop路径"
         }
       }
     }
   }
   ```

4. **重启Cursor**

### 方法二：使用文件通信桥接（推荐，更稳定）

1. **完成方法一的前两步**

2. **安装Photoshop桥接脚本**
   
   - 将 `ps_bridge.jsx` 复制到 Photoshop 的脚本目录：
     - Windows: `C:\Program Files\Adobe\Adobe Photoshop 2024\Presets\Scripts\`
     - 或者任意位置，然后在Photoshop中手动运行一次
   
   - 修改 `ps_bridge.jsx` 中的 `COMM_DIR` 路径，使其指向MCP服务器的 `communication` 目录

3. **设置Photoshop事件监听器（可选）**
   
   创建一个事件监听器脚本，自动运行桥接脚本：
   - 在Photoshop中：编辑 > 首选项 > 脚本和事件管理器
   - 添加事件监听器，触发时运行 `ps_bridge.jsx`

4. **修改MCP服务器使用文件通信**
   
   在 `index.js` 中，将 `executeExtendScript` 函数替换为使用 `communicateWithPhotoshop` 函数。

## 验证安装

1. 打开Cursor
2. 在AI助手中输入："在Photoshop中创建一个800x600的测试文档"
3. 如果成功，你应该看到响应，并且Photoshop中会创建新文档

## 常见问题

### Q: 提示找不到Photoshop
A: 检查 `PHOTOSHOP_PATH` 环境变量或代码中的路径是否正确

### Q: 脚本执行失败
A: 
- 确保Photoshop已安装且支持ExtendScript（CS6+）
- 检查是否有权限执行脚本
- 尝试使用方法二（文件通信方式）

### Q: 响应超时
A: 
- 确保Photoshop正在运行
- 如果使用方法二，确保桥接脚本正在运行
- 增加超时时间

### Q: 权限错误
A: 
- 确保对 `communication` 和 `ps_scripts` 目录有读写权限
- 可能需要以管理员身份运行

## 下一步

- 查看 `README.md` 了解所有可用功能
- 尝试不同的工具命令
- 根据需要自定义ExtendScript脚本

