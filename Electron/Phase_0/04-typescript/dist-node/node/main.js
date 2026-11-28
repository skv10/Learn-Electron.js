"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
// "Main process" side: implements the shared contract using Node APIs.
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const api = {
    async listFiles(folder) {
        const entries = await fs.readdir(folder, { withFileTypes: true });
        return Promise.all(entries.map(async (e) => ({
            name: e.name,
            isDirectory: e.isDirectory(),
            sizeBytes: e.isDirectory() ? 0 : (await fs.stat(path.join(folder, e.name))).size,
        })));
    },
    getPlatform: () => process.platform,
};
async function run() {
    console.log('[TS node] platform:', api.getPlatform());
    const files = await api.listFiles(path.join(__dirname, '..', '..', 'src'));
    console.log('[TS node] src contains:', files.map((f) => f.name));
    // 🧪 TRY IT: uncomment the next line and run `npm run build:node`.
    // You'll get an error because DOM types are not available in Node.
    // document.title = 'nope';
}
run();
//# sourceMappingURL=main.js.map