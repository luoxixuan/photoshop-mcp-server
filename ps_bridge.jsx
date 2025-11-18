/**
 * Photoshop MCP桥接脚本
 * 此脚本应在Photoshop中持续运行，监听来自MCP服务器的请求
 * 
 * 安装方法：
 * 1. 将此文件复制到 Photoshop/Presets/Scripts/ 目录
 * 2. 在Photoshop中：文件 > 脚本 > 浏览... 选择此文件
 * 3. 或者通过事件监听器自动运行
 */

// 配置：通信目录路径（需要与MCP服务器中的COMM_DIR匹配）
var COMM_DIR = "G:/WorkSpace/sszgh5/client_core/photoshop-mcp-server/communication";
var REQUEST_FILE = new File(COMM_DIR + "/request.json");
var RESPONSE_FILE = new File(COMM_DIR + "/response.json");
var LOCK_FILE = new File(COMM_DIR + "/lock.txt");

// 辅助函数：读取JSON文件
function readJSON(file) {
  if (!file.exists) {
    return null;
  }
  file.open('r');
  var content = file.read();
  file.close();
  try {
    return JSON.parse(content);
  } catch (e) {
    return null;
  }
}

// 辅助函数：写入JSON文件
function writeJSON(file, data) {
  file.open('w');
  file.write(JSON.stringify(data, null, 2));
  file.close();
}

// 辅助函数：检查是否有新请求
function hasNewRequest() {
  return LOCK_FILE.exists;
}

// 处理请求
function handleRequest(request) {
  var response = {
    requestId: request.id,
    success: false,
    result: null,
    error: null
  };

  try {
    switch (request.action) {
      case 'get_active_document':
        if (app.documents.length === 0) {
          response.error = "没有打开的文档";
        } else {
          var doc = app.activeDocument;
          var layers = [];
          for (var i = 0; i < doc.layers.length; i++) {
            layers.push({
              name: doc.layers[i].name,
              visible: doc.layers[i].visible,
              kind: doc.layers[i].kind.toString()
            });
          }
          response.result = {
            name: doc.name,
            width: doc.width.value,
            height: doc.height.value,
            resolution: doc.resolution,
            layers: layers
          };
          response.success = true;
        }
        break;

      case 'open_document':
        var file = new File(request.params.filePath);
        if (!file.exists) {
          response.error = "文件不存在: " + request.params.filePath;
        } else {
          var doc = app.open(file);
          response.result = {
            name: doc.name,
            width: doc.width.value,
            height: doc.height.value,
            resolution: doc.resolution
          };
          response.success = true;
        }
        break;

      case 'create_document':
        var doc = app.documents.add(
          UnitValue(request.params.width, "px"),
          UnitValue(request.params.height, "px"),
          request.params.resolution || 72,
          request.params.name || "Untitled",
          NewDocumentMode.RGB
        );
        response.result = {
          name: doc.name,
          width: doc.width.value,
          height: doc.height.value,
          resolution: doc.resolution
        };
        response.success = true;
        break;

      case 'save_document':
        if (app.documents.length === 0) {
          response.error = "没有打开的文档";
        } else {
          var doc = app.activeDocument;
          var file = new File(request.params.filePath);
          var format = request.params.format || 'psd';
          var saveOptions;
          
          switch (format.toLowerCase()) {
            case 'psd':
              saveOptions = new PhotoshopSaveOptions();
              break;
            case 'jpg':
            case 'jpeg':
              saveOptions = new JPEGSaveOptions();
              saveOptions.quality = 12;
              break;
            case 'png':
              saveOptions = new PNGSaveOptions();
              break;
            default:
              saveOptions = new PhotoshopSaveOptions();
          }
          
          doc.saveAs(file, saveOptions);
          response.result = { filePath: request.params.filePath };
          response.success = true;
        }
        break;

      case 'create_layer':
        if (app.documents.length === 0) {
          response.error = "没有打开的文档";
        } else {
          var doc = app.activeDocument;
          var layer = doc.artLayers.add();
          layer.name = request.params.name;
          response.result = {
            name: layer.name,
            visible: layer.visible
          };
          response.success = true;
        }
        break;

      case 'get_layers':
        if (app.documents.length === 0) {
          response.error = "没有打开的文档";
        } else {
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
              if (layer.typename === "LayerSet") {
                getLayers(layer, (prefix ? prefix + "/" : "") + layer.name);
              }
            }
          }
          
          getLayers(doc, "");
          response.result = { layers: layers };
          response.success = true;
        }
        break;

      case 'set_layer_visibility':
        if (app.documents.length === 0) {
          response.error = "没有打开的文档";
        } else {
          var doc = app.activeDocument;
          var layerName = request.params.layerName;
          var visible = request.params.visible;
          var found = false;
          
          function findLayer(layerSet, name) {
            for (var i = 0; i < layerSet.layers.length; i++) {
              if (layerSet.layers[i].name === name) {
                layerSet.layers[i].visible = visible;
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
            response.success = true;
          } else {
            response.error = "未找到图层: " + layerName;
          }
        }
        break;

      case 'execute_script':
        // 执行自定义脚本（需要安全考虑）
        try {
          eval(request.params.script);
          response.success = true;
          response.result = { executed: true };
        } catch (e) {
          response.error = e.toString();
        }
        break;

      default:
        response.error = "未知的操作: " + request.action;
    }
  } catch (e) {
    response.error = e.toString();
  }

  // 写入响应
  writeJSON(RESPONSE_FILE, response);
  
  // 删除锁文件
  if (LOCK_FILE.exists) {
    LOCK_FILE.remove();
  }
}

// 主循环（如果作为事件监听器运行）
function main() {
  if (hasNewRequest()) {
    var request = readJSON(REQUEST_FILE);
    if (request) {
      handleRequest(request);
    }
  }
}

// 如果直接运行此脚本
if (typeof app !== 'undefined') {
  main();
}

// 导出函数供事件监听器使用
function processMCPRequest() {
  main();
}

