# 离线测试

使用 Node.js 22。在仓库根目录运行以下命令。

```sh
npm --prefix tests ci --ignore-scripts
npm --prefix tests test
```

测试默认读取相邻的 `extension/` 目录。设置环境变量 `BBC_FOLDER` 可改用另一个解压后的扩展目录。

- `test.mjs` 覆盖选择和确认、旧会话、附件、停止和防重复发送。
- `success.test.mjs` 覆盖成功弹窗、延时加载和「留在此页」操作。
- `daily.test.mjs` 检查每日上限与单批数量能否独立设置。
- `batch.mjs` 模拟 100 条岗位，验证既有记录、跳过的会话、发送结果和次数统计。
- `repro-receipt.mjs` 可以单独运行，用两条模拟岗位观察回执流程。

安装测试依赖后，测试本身不需要网络。运行时使用虚构的职位数据、内存存储和模拟页面，不打开 Chrome，也不会访问真实的 BOSS 账号。
