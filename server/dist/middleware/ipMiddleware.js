"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ipMiddleware = ipMiddleware;
exports.getRecentAccesses = getRecentAccesses;
const geoip_lite_1 = __importDefault(require("geoip-lite"));
const MAX_ENTRIES = 500;
const accessLog = [];
// req.ip honours `trust proxy` (set in app.ts), so a client-forged X-Forwarded-For is ignored.
function extractIp(req) {
    return (req.ip ?? req.socket.remoteAddress ?? 'unknown').replace(/^::ffff:/, '');
}
function anonymizeIp(ip) {
    if (ip.includes(':')) {
        // IPv6 — keep at most the first 4 groups, never past a '::' (it would keep the whole address)
        return ip.split('::')[0].split(':').slice(0, 4).join(':') + ':****';
    }
    // IPv4 — zero last octet
    const parts = ip.split('.');
    if (parts.length === 4)
        return `${parts[0]}.${parts[1]}.${parts[2]}.***`;
    return ip;
}
function ipMiddleware(req, res, next) {
    const rawIp = extractIp(req);
    const geo = geoip_lite_1.default.lookup(rawIp);
    const timestamp = new Date().toISOString();
    // Logged on finish so the matched route pattern is known: /api/player/:id, never the playerId itself.
    res.on('finish', () => {
        const entry = {
            anonymizedIp: anonymizeIp(rawIp),
            country: geo?.country ?? null,
            city: geo?.city ?? null,
            region: geo?.region ?? null,
            timestamp,
            route: req.route?.path ? `${req.baseUrl}${req.route.path}` : 'unmatched',
            method: req.method,
        };
        if (accessLog.length >= MAX_ENTRIES) {
            accessLog.shift();
        }
        accessLog.push(entry);
    });
    next();
}
function getRecentAccesses(limit = 100) {
    return accessLog.slice(-limit).reverse();
}
//# sourceMappingURL=ipMiddleware.js.map