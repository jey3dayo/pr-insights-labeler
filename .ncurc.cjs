module.exports = {
  upgrade: false,
  reject: [
    // typescript - v5系に固定
    // typescript-eslint 8.x が TS 7.0 を明示的に拒否する（"does not support TS 7.0"）。
    // typescript-eslint が TS 7 に対応するまで v5 系を維持する
    'typescript',
  ],
};
