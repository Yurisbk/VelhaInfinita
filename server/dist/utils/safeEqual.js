"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.safeEqual = safeEqual;
const crypto_1 = __importDefault(require("crypto"));
const sha256 = (s) => crypto_1.default.createHash('sha256').update(s).digest();
/** Constant-time secret comparison; hashing both sides first hides the length too. */
function safeEqual(provided, expected) {
    return typeof provided === 'string' && crypto_1.default.timingSafeEqual(sha256(provided), sha256(expected));
}
//# sourceMappingURL=safeEqual.js.map