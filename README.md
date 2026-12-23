# atelier-nord

这是「商品工作台」生成的展示站产物，**不要手改这里的文件**。

每次在本地工作台点「发布 → 生成站点」，再用 `tools/deploy_site.py` 推一次，
GitHub 收到新提交，Cloudflare Pages 会自动重新构建并上线。

- 站点源模板：`eu-store/web/preview/`
- 生成逻辑：`eu-store/server/publish.py`
- 生成时间与商品数记录在 `data/publish-info.json`

改样式、改文案请回工作台改模板后重新发布，直接改这里会被下一次发布覆盖。
