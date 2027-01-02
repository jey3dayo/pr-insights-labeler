module.exports = {
  upgrade: false,
  reject: [
    // p-limit は v3.1.0 に固定（package.json の dependencies 参照）
    // v4 以降は ESM 専用で、@vercel/ncc のバンドル時にコード分割が発生する。
    // 単一ファイルのバンドルを維持するため、v3 系を使用する。
    'p-limit',

    // typescript は v5 系に固定
    // typescript-eslint 8.x（package.json の devDependencies 参照）は TS 7.0 を明示的に拒否する。
    // typescript-eslint が TS 7 に対応するまで v5 系を維持する。
    'typescript',
  ],
};
