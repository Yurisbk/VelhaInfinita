"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NAME_MAX_LENGTH = void 0;
exports.sanitizeName = sanitizeName;
exports.NAME_MAX_LENGTH = 20;
// Invisible in any position: Default_Ignorable (Hangul fillers U+3164/U+115F/U+1160/U+FFA0, CGJ,
// variation selectors, tags, ZW*, bidi) plus the Khitan filler U+16FE4, a mark that is not in that set.
const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\u{16FE4}]/gu;
// Allowed: letters + marks, decimal digits, space and _ - . — everything else goes,
// which already covers control (Cc), format (Cf) and line/paragraph separators (Zl, Zp).
const NOT_ALLOWED = /[^\p{L}\p{M}\p{Nd} _.-]/gu;
// Marks stay allowed, but a name needs one visible char: a lone accent falls back.
const VISIBLE = /[^\p{M} ]/u;
/** Same rule as the app (M7.1). Returns `fallback` when nothing usable is left. */
function sanitizeName(raw, fallback) {
    if (typeof raw !== 'string')
        return fallback;
    // NFC last: anything stripped between a letter and its accent (CGJ, a control char) no longer blocks composition.
    const cleaned = raw.replace(INVISIBLE, '').replace(NOT_ALLOWED, '').normalize('NFC').replace(/ {2,}/g, ' ').trim();
    // Cut by code point so astral letters are never split in half.
    const name = Array.from(cleaned).slice(0, exports.NAME_MAX_LENGTH).join('').trim();
    return VISIBLE.test(name) ? name : fallback;
}
//# sourceMappingURL=sanitizeName.js.map