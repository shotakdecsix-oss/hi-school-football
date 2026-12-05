// 3D 観戦のカメラの既定（任意）。defaultCam が無ければ従来どおり（保存された設定）。
// あるとき: 追従先（followTarget。0以上=出場中）がいる間は defaultCam、いない間は fallback（従来の既定）。
export const initialCamera = (stored, defaultCam, followTarget) => (defaultCam && followTarget >= 0 ? defaultCam : stored);
export const autoCamera = (defaultCam, followTarget, fallback = 'tv') => (followTarget >= 0 ? { cam: defaultCam, target: followTarget } : { cam: fallback, target: -1 });
