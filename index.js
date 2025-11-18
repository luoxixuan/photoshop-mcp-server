#!/usr/bin/env node

/**
 * Photoshop MCP服务器
 * 通过ExtendScript API与Adobe Photoshop通信
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { spawn } from 'child_process';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// 配置路径
const PS_SCRIPT_DIR = join(__dirname, 'ps_scripts');
const COMM_DIR = join(__dirname, 'communication');
const REQUEST_FILE = join(COMM_DIR, 'request.json');
const RESPONSE_FILE = join(COMM_DIR, 'response.json');
const LOCK_FILE = join(COMM_DIR, 'lock.txt');

// 确保目录存在
async function ensureDirectories() {
  if (!existsSync(PS_SCRIPT_DIR)) {
    await mkdir(PS_SCRIPT_DIR, { recursive: true });
  }
  if (!existsSync(COMM_DIR)) {
    await mkdir(COMM_DIR, { recursive: true });
  }
}

// 执行ExtendScript脚本
async function executeExtendScript(scriptContent, timeout = 10000) {
  // 创建临时脚本文件
  const scriptFile = join(PS_SCRIPT_DIR, `temp_${Date.now()}.jsx`);
  await writeFile(scriptFile, scriptContent, 'utf-8');

  try {
    // 通过ExtendScript Toolkit或直接调用Photoshop执行脚本
    // Windows路径示例
    const psPath = process.env.PHOTOSHOP_PATH || 
      'C:\\Program Files\\Adobe\\Adobe Photoshop 2024\\Photoshop.exe';
    
    // 使用ExtendScript Toolkit执行（如果已安装）
    // 或者通过Photoshop的脚本执行功能
    const command = `"${psPath}" -script "${scriptFile}"`;
    
    return new Promise((resolve, reject) => {
      const child = spawn('cmd', ['/c', command], {
        shell: true,
        stdio: 'pipe'
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      const timer = setTimeout(() => {
        child.kill();
        reject(new Error('脚本执行超时'));
      }, timeout);

      child.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) {
          resolve({ stdout, stderr });
        } else {
          reject(new Error(`脚本执行失败: ${stderr || stdout}`));
        }
      });

      child.on('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
    });
  } finally {
    // 清理临时文件（可选）
    // await unlink(scriptFile).catch(() => {});
  }
}

// 通过文件系统与Photoshop通信（更可靠的方法）
async function communicateWithPhotoshop(action, params = {}) {
  const request = {
    id: Date.now().toString(),
    action,
    params,
    timestamp: new Date().toISOString()
  };

  // 写入请求文件
  await writeFile(REQUEST_FILE, JSON.stringify(request, null, 2), 'utf-8');
  
  // 创建锁文件，通知Photoshop有新的请求
  await writeFile(LOCK_FILE, request.id, 'utf-8');

  // 等待响应（轮询方式）
  const maxWait = 30000; // 30秒超时
  const pollInterval = 100; // 每100ms检查一次
  const startTime = Date.now();

  while (Date.now() - startTime < maxWait) {
    if (existsSync(RESPONSE_FILE)) {
      try {
        const responseContent = await readFile(RESPONSE_FILE, 'utf-8');
        const response = JSON.parse(responseContent);
        
        // 检查响应ID是否匹配
        if (response.requestId === request.id) {
          // 清理响应文件
          // await unlink(RESPONSE_FILE).catch(() => {});
          return response;
        }
      } catch (error) {
        // 文件可能正在写入，继续等待
      }
    }
    await new Promise(resolve => setTimeout(resolve, pollInterval));
  }

  throw new Error('等待Photoshop响应超时');
}

// 创建MCP服务器
const server = new Server(
  {
    name: 'photoshop-mcp-server',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
      resources: {},
    },
  }
);

// 列出可用工具
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'ps_open_document',
        description: '在Photoshop中打开文档',
        inputSchema: {
          type: 'object',
          properties: {
            filePath: {
              type: 'string',
              description: '要打开的文档路径',
            },
          },
          required: ['filePath'],
        },
      },
      {
        name: 'ps_create_document',
        description: '创建新的Photoshop文档',
        inputSchema: {
          type: 'object',
          properties: {
            width: {
              type: 'number',
              description: '文档宽度（像素）',
            },
            height: {
              type: 'number',
              description: '文档高度（像素）',
            },
            name: {
              type: 'string',
              description: '文档名称',
            },
            resolution: {
              type: 'number',
              description: '分辨率（DPI），默认72',
              default: 72,
            },
          },
          required: ['width', 'height'],
        },
      },
      {
        name: 'ps_save_document',
        description: '保存当前文档',
        inputSchema: {
          type: 'object',
          properties: {
            filePath: {
              type: 'string',
              description: '保存路径',
            },
            format: {
              type: 'string',
              description: '保存格式（psd, jpg, png等）',
              default: 'psd',
            },
          },
          required: ['filePath'],
        },
      },
      {
        name: 'ps_get_active_document',
        description: '获取当前活动文档信息',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      {
        name: 'ps_create_layer',
        description: '在当前文档中创建新图层',
        inputSchema: {
          type: 'object',
          properties: {
            name: {
              type: 'string',
              description: '图层名称',
            },
            layerType: {
              type: 'string',
              description: '图层类型（normal, text, shape等）',
              default: 'normal',
            },
          },
          required: ['name'],
        },
      },
      {
        name: 'ps_get_layers',
        description: '获取文档中的所有图层',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      {
        name: 'ps_set_layer_visibility',
        description: '设置图层可见性',
        inputSchema: {
          type: 'object',
          properties: {
            layerName: {
              type: 'string',
              description: '图层名称',
            },
            visible: {
              type: 'boolean',
              description: '是否可见',
            },
          },
          required: ['layerName', 'visible'],
        },
      },
      {
        name: 'ps_apply_filter',
        description: '对图层应用滤镜',
        inputSchema: {
          type: 'object',
          properties: {
            layerName: {
              type: 'string',
              description: '图层名称',
            },
            filterName: {
              type: 'string',
              description: '滤镜名称（如：GaussianBlur, UnsharpMask等）',
            },
            parameters: {
              type: 'object',
              description: '滤镜参数',
            },
          },
          required: ['layerName', 'filterName'],
        },
      },
      {
        name: 'ps_execute_script',
        description: '执行自定义ExtendScript代码',
        inputSchema: {
          type: 'object',
          properties: {
            script: {
              type: 'string',
              description: 'ExtendScript代码',
            },
          },
          required: ['script'],
        },
      },
    ],
  };
});

// 处理工具调用
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result;

    switch (name) {
      case 'ps_open_document': {
        const script = `
          try {
            var file = new File("${args.filePath.replace(/\\/g, '/')}");
            var doc = app.open(file);
            var result = {
              success: true,
              document: {
                name: doc.name,
                width: doc.width,
                height: doc.height,
                resolution: doc.resolution
              }
            };
            writeResult(JSON.stringify(result));
          } catch (e) {
            writeResult(JSON.stringify({ success: false, error: e.toString() }));
          }
        `;
        result = await executeExtendScript(wrapScript(script));
        break;
      }

      case 'ps_create_document': {
        const script = `
          try {
            var doc = app.documents.add(
              UnitValue(${args.width}, "px"),
              UnitValue(${args.height}, "px"),
              ${args.resolution || 72},
              "${args.name || 'Untitled'}",
              NewDocumentMode.RGB
            );
            var result = {
              success: true,
              document: {
                name: doc.name,
                width: doc.width.value,
                height: doc.height.value,
                resolution: doc.resolution
              }
            };
            writeResult(JSON.stringify(result));
          } catch (e) {
            writeResult(JSON.stringify({ success: false, error: e.toString() }));
          }
        `;
        result = await executeExtendScript(wrapScript(script));
        break;
      }

      case 'ps_save_document': {
        const script = `
          try {
            if (app.documents.length === 0) {
              writeResult(JSON.stringify({ success: false, error: "没有打开的文档" }));
              return;
            }
            var doc = app.activeDocument;
            var file = new File("${args.filePath.replace(/\\/g, '/')}");
            var saveOptions = new ${getSaveOptions(args.format || 'psd')}();
            doc.saveAs(file, saveOptions);
            writeResult(JSON.stringify({ success: true, filePath: "${args.filePath}" }));
          } catch (e) {
            writeResult(JSON.stringify({ success: false, error: e.toString() }));
          }
        `;
        result = await executeExtendScript(wrapScript(script));
        break;
      }

      case 'ps_get_active_document': {
        const script = `
          try {
            if (app.documents.length === 0) {
              writeResult(JSON.stringify({ success: false, error: "没有打开的文档" }));
              return;
            }
            var doc = app.activeDocument;
            var layers = [];
            for (var i = 0; i < doc.layers.length; i++) {
              layers.push({
                name: doc.layers[i].name,
                visible: doc.layers[i].visible,
                kind: doc.layers[i].kind.toString()
              });
            }
            var result = {
              success: true,
              document: {
                name: doc.name,
                width: doc.width.value,
                height: doc.height.value,
                resolution: doc.resolution,
                layers: layers
              }
            };
            writeResult(JSON.stringify(result));
          } catch (e) {
            writeResult(JSON.stringify({ success: false, error: e.toString() }));
          }
        `;
        result = await executeExtendScript(wrapScript(script));
        break;
      }

      case 'ps_create_layer': {
        const script = `
          try {
            if (app.documents.length === 0) {
              writeResult(JSON.stringify({ success: false, error: "没有打开的文档" }));
              return;
            }
            var doc = app.activeDocument;
            var layer = doc.artLayers.add();
            layer.name = "${args.name}";
            var result = {
              success: true,
              layer: {
                name: layer.name,
                visible: layer.visible
              }
            };
            writeResult(JSON.stringify(result));
          } catch (e) {
            writeResult(JSON.stringify({ success: false, error: e.toString() }));
          }
        `;
        result = await executeExtendScript(wrapScript(script));
        break;
      }

      case 'ps_get_layers': {
        const script = `
          try {
            if (app.documents.length === 0) {
              writeResult(JSON.stringify({ success: false, error: "没有打开的文档" }));
              return;
            }
            var doc = app.activeDocument;
            var layers = [];
            function getLayers(layerSet, prefix) {
              for (var i = 0; i < layerSet.layers.length; i++) {
                var layer = layerSet.layers[i];
                layers.push({
                  name: (prefix ? prefix + "/" : "") + layer.name,
                  visible: layer.visible,
                  kind: layer.kind.toString()
                });
                if (layer.typename === "ArtLayer") {
                  // 已经是图层
                } else if (layer.typename === "LayerSet") {
                  getLayers(layer, (prefix ? prefix + "/" : "") + layer.name);
                }
              }
            }
            getLayers(doc, "");
            var result = {
              success: true,
              layers: layers
            };
            writeResult(JSON.stringify(result));
          } catch (e) {
            writeResult(JSON.stringify({ success: false, error: e.toString() }));
          }
        `;
        result = await executeExtendScript(wrapScript(script));
        break;
      }

      case 'ps_set_layer_visibility': {
        const script = `
          try {
            if (app.documents.length === 0) {
              writeResult(JSON.stringify({ success: false, error: "没有打开的文档" }));
              return;
            }
            var doc = app.activeDocument;
            var layerName = "${args.layerName}";
            var found = false;
            function findLayer(layerSet, name) {
              for (var i = 0; i < layerSet.layers.length; i++) {
                if (layerSet.layers[i].name === name) {
                  layerSet.layers[i].visible = ${args.visible};
                  found = true;
                  return;
                }
                if (layerSet.layers[i].typename === "LayerSet") {
                  findLayer(layerSet.layers[i], name);
                }
              }
            }
            findLayer(doc, layerName);
            if (found) {
              writeResult(JSON.stringify({ success: true }));
            } else {
              writeResult(JSON.stringify({ success: false, error: "未找到图层: " + layerName }));
            }
          } catch (e) {
            writeResult(JSON.stringify({ success: false, error: e.toString() }));
          }
        `;
        result = await executeExtendScript(wrapScript(script));
        break;
      }

      case 'ps_execute_script': {
        result = await executeExtendScript(wrapScript(args.script));
        break;
      }

      default:
        throw new Error(`未知的工具: ${name}`);
    }

    // 解析结果
    let parsedResult;
    try {
      parsedResult = JSON.parse(result.stdout);
    } catch (e) {
      parsedResult = { success: false, error: result.stdout || result.stderr };
    }

    if (parsedResult.success) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(parsedResult, null, 2),
          },
        ],
      };
    } else {
      return {
        content: [
          {
            type: 'text',
            text: `错误: ${parsedResult.error || '未知错误'}`,
          },
        ],
        isError: true,
      };
    }
  } catch (error) {
    return {
      content: [
        {
          type: 'text',
          text: `执行失败: ${error.message}`,
        },
      ],
      isError: true,
    };
  }
});

// 包装ExtendScript，添加辅助函数
function wrapScript(script) {
  return `
    // 辅助函数：写入结果到文件
    function writeResult(result) {
      var file = new File("${RESPONSE_FILE.replace(/\\/g, '/')}");
      file.open('w');
      file.write(result);
      file.close();
    }

    // 获取保存选项
    function getSaveOptions(format) {
      switch (format.toLowerCase()) {
        case 'psd':
          return 'PhotoshopSaveOptions';
        case 'jpg':
        case 'jpeg':
          return 'JPEGSaveOptions';
        case 'png':
          return 'PNGSaveOptions';
        default:
          return 'PhotoshopSaveOptions';
      }
    }

    ${script}
  `;
}

// 获取保存选项类名
function getSaveOptions(format) {
  switch (format.toLowerCase()) {
    case 'psd':
      return 'PhotoshopSaveOptions';
    case 'jpg':
    case 'jpeg':
      return 'JPEGSaveOptions';
    case 'png':
      return 'PNGSaveOptions';
    default:
      return 'PhotoshopSaveOptions';
  }
}

// 列出资源
server.setRequestHandler(ListResourcesRequestSchema, async () => {
  return {
    resources: [
      {
        uri: 'photoshop://active-document',
        name: '当前活动文档',
        description: '获取当前Photoshop中活动的文档信息',
        mimeType: 'application/json',
      },
    ],
  };
});

// 读取资源
server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const { uri } = request.params;

  if (uri === 'photoshop://active-document') {
    try {
      const script = wrapScript(`
        try {
          if (app.documents.length === 0) {
            writeResult(JSON.stringify({ success: false, error: "没有打开的文档" }));
            return;
          }
          var doc = app.activeDocument;
          var result = {
            success: true,
            document: {
              name: doc.name,
              width: doc.width.value,
              height: doc.height.value,
              resolution: doc.resolution,
              mode: doc.mode.toString()
            }
          };
          writeResult(JSON.stringify(result));
        } catch (e) {
          writeResult(JSON.stringify({ success: false, error: e.toString() }));
        }
      `);
      const result = await executeExtendScript(script);
      const parsed = JSON.parse(result.stdout);
      
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(parsed, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        contents: [
          {
            uri,
            mimeType: 'text/plain',
            text: `错误: ${error.message}`,
          },
        ],
      };
    }
  }

  throw new Error(`未知的资源URI: ${uri}`);
});

// 启动服务器
async function main() {
  await ensureDirectories();
  
  const transport = new StdioServerTransport();
  await server.connect(transport);
  
  console.error('Photoshop MCP服务器已启动');
}

main().catch(console.error);

