export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

let probe: HTMLDivElement | null = null;
const cache: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * อ่านค่า safe-area ของเครื่อง (รอยบาก iPhone / แถบล่าง) มาใช้ใน canvas
 * ทำโดยวัดจาก div ที่ตั้ง padding เป็น env(safe-area-inset-*) เพราะ JS อ่าน env() ตรงๆ ไม่ได้
 */
export function refreshInsets(): Insets {
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding-top:env(safe-area-inset-top,0px);padding-right:env(safe-area-inset-right,0px);' +
      'padding-bottom:env(safe-area-inset-bottom,0px);padding-left:env(safe-area-inset-left,0px);';
    document.body.appendChild(probe);
  }
  const cs = getComputedStyle(probe);
  cache.top = parseFloat(cs.paddingTop) || 0;
  cache.right = parseFloat(cs.paddingRight) || 0;
  cache.bottom = parseFloat(cs.paddingBottom) || 0;
  cache.left = parseFloat(cs.paddingLeft) || 0;
  return cache;
}

export function getInsets(): Insets {
  return cache;
}
