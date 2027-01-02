module.exports = {
  upgrade: false,
  reject: [
    // typescript は v5 系に固定
    // typescript-eslint 8.x（package.json の devDependencies 参照）は TS 7.0 を明示的に拒否する。
    // typescript-eslint が TS 7 に対応するまで v5 系を維持する。
    'typescript',
  ],
};
