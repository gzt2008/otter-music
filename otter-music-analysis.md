# Otter Music 项目全文件分析（已逐文件核验）

> Capacitor 混合架构音乐播放器，仅面向 Android（`IS_NATIVE` Web 分支为历史遗留）。
> 技术栈：React 19 + Vite + Tailwind 4 + shadcn/ui (New York) + Zustand 5 ｜ 后端 Cloudflare Pages Functions (Hono) ｜ 共享类型 `shared/`（`@otter-music/shared`）｜ 原生层 Capacitor 8 + 自定义 Java 插件。
> 核验方式：核心架构文件逐一打开源文件确认；标注 [修正] 的为与原计划副本不一致之处。

---

## 1. 顶层配置与入口

| 文件 | 作用 |
|---|---|
| `package.json` | workspaces: `shared`、`functions`。脚本：`dev`/`build`(`tsc -b && vite build`)/`typecheck`(`tsc --noEmit`)/`lint`/`test`(vitest)/`cap:sync:android`/`build:android:release`。依赖：Capacitor 8 全家桶、`@jofr/capacitor-media-session`（媒体会话）、`node-forge`（加密）、zustand 5、react-router-dom 7、vaul(抽屉)、@dnd-kit(拖拽)、browser-id3-writer(ID3)、qrcode.react、@tanstack/react-virtual、swr、next-themes、uuid、colord、date-fns。`postinstall: patch-package` 自动应用 `patches/`。 |
| `vite.config.ts` | Vite + vitest 配置。`createBilibiliProxyPlugin` 工厂（dev 中间件，参数化 validate/buildHeaders）；`matchPackage` 按 `/node_modules/${pkg}/` 精确匹配做 chunk 拆分（防 react-vendor 被 react-router/react-hot-toast/radix 等无关依赖撑大）；`__APP_VERSION__` 注入；vite-plugin-pwa。 |
| `index.html` | `#root` 挂载点；基础 OG meta（og:title/description/image/url，供微信/QQ 抓取）；双主题 theme-color（light `#1daa72` / dark `#0f151f`）；favicon.svg。 |
| `capacitor.config.ts` | appId `com.otterhub.music`、webDir `dist`、`SystemBars.insetsHandling: "css"`。 |
| `tsconfig.json` | 前端 TS 配置，`@/*` → `src/*`。 |
| `postcss.config.cjs` / `components.json` / `.prettierrc` / `eslint.config.js` / `.husky/` / `.lintstagedrc` | Tailwind/shadcn、Prettier、ESLint、husky pre-commit/pre-push、lint-staged。 |
| `src/sw.ts` | Workbox SW：`skipWaiting`+`clientsClaim`（立即激活新版本）、`cleanupOutdatedCaches`、precache 应用壳；导航 NetworkFirst(3s 超时, 10 条/5min)；音频 CacheFirst 但排除 `/proxy` 路径（瞬时中转不缓存）；兜底 catch handler。 |
| `sign-apk.ps1` | PowerShell 签名 release APK。 |
| `scripts/ci-test.js` | CI 跑 vitest 入口。 |
| `scripts/update-mobile-version.js` | 同步 package.json 版本到 android/app/build.gradle（`version` npm script 调用）。 |
| `scripts/verify-car-lyric.mjs` | 车机歌词（AVRCP TITLE）自检脚本。 |
| `AGENTS.md` | 仓库规范：架构表、命令、多端适配、音源 Provider 能力规范、媒体会话/车机歌词、patch-package 流程、Lucide WebView 兼容、统一退出栈 useExitLayer。 |

---

## 2. `src/` 前端

### 2.1 入口与布局

| 文件 | 作用 |
|---|---|
| `main.tsx` | React 入口：`initializeLogger()` → `createRoot` 渲染 `StrictMode > ErrorBoundary > RootLayout > App`。 |
| `Layout.tsx` | 薄壳：`NativeThemeProvider`（attribute="class"）+ 全局 `Toaster`（react-hot-toast，top-center，安全区偏移 `calc(24px + var(--safe-area-top))`，2s 时长）。 |
| `App.tsx` | 顶层组件，启动副作用：`syncKey` 变化时 `checkAndSync()`（ref 防重入）；延迟 2s 检查更新（受 `enableUpdateNotify` 控制）；`useDownloadStore.init()`；空闲时 `cleanupCache()`；`preloadRouteChunks()`；`beforeunload` 时 `revokeAll()` 释放 blob；原生端监听 appStateChange/pause/resume 控制 Bilibili 代理服务器生命周期（后台 stop，resume 时下次播放自动启动）。返回 `<RouterProvider router={router} />`。 |
| `router.tsx` | `createBrowserRouter`：根路由 `components/RootLayout` + 19 条子路由（Search/Favorites/Mine/PlaylistDetail/LocalMusic/MarketPlaylistDetail/ArtistDetail/AlbumDetail/Queue/History/Settings/Trash/PodcastDetail/BilibiliCollectionDetail/BilibiliArtistDetail/AlistBrowser/BillboardChart/AwardsChart），全部来自 RouteWrappers；`/admin` 懒加载 AdminPage。 |
| `routes/RouteWrappers.tsx` | 路由组件工厂：懒加载所有页面；`usePlaybackState()` 精确订阅播放状态避免 queue 数组变化引发重渲染；`withSuspense` HOC；`createNeteaseRoute` 复用生成 playlist/artist/album 三条详情路由。 |
| `routes/preload.ts` | `preloadRouteChunks()`：首屏 `requestIdleCallback`（5s 超时，兜底 3s setTimeout）预取 FavoritesView/MinePage/QueuePage chunk，返回取消函数。 |

### 2.2 `src/types/`

| 文件 | 作用 |
|---|---|
| `index.ts` | **仅导出 `GithubUrl` 常量**。[修正] 原计划称其 re-export 共享音乐类型，实际共享类型重导出在 `music.ts`。 |
| `music.ts` | 重导出 `@otter-music/shared` 音乐类型（`MusicTrack`/`MusicSource`/`Playlist`/`SongLyric`/`SearchPageResult`/`MergedMusicTrack`/`SearchIntent`/`SourceConfig` 等）+ `DEFAULT_SOURCE_CONFIGS`、`aggregatedSourceOptions`、`searchOptions`、`sourceBadgeStyles`、`sourceLabels`。 |
| `podcast.ts` | 重导出播客类型 + `DEFAULT_RSS_SOURCES`（8 个精选中英文播客源，id 前缀 `default-`）。 |
| `alist.ts` | 重导出 `AlistServer`、`AlistFsItem`。 |
| `forge.d.ts` | node-forge 子模块（AES/RSA）声明。 |

### 2.3 `src/store/`（Zustand，persist 至 IndexedDB）

`index.ts` 统一 re-export。核心 `music-store/` 是 slice 组合：

| 文件 | 作用 |
|---|---|
| `store-keys.ts` | 各 store 的 IndexedDB 键名常量（15 个：`oh_music_store`、`oh_sync_store` 等）。 |
| `music-store/index.ts` | `useMusicStore`：组合 favorites/playlist/playback/search/ui/download-settings/sleep-timer 七 slice；`persist` + `idbStorage`；`merge` 合并 sourceConfigs（过滤已删音源、追加新增）；`partialize` 选择性持久化。 |
| `music-store/types.ts` | `MusicState` 类型。 |
| `music-store/playback-slice.ts` | 播放核心：queue/originalQueue/currentIndex/contextId、`insertNext`（下一首插入语义）、repeat/shuffle、volume/speed、`seek`/`seekTargetTime`、`currentAudioUrl`、`hasUserGesture`（播放需用户手势）、`consecutiveFailures`/`maxConsecutiveFailures`（连播失败上限）、`urlRecoveryKey`（错误恢复触发器）。 |
| `music-store/playlist-slice.ts` | 歌单 CRUD、软删除/恢复、批量增删、排序。 |
| `music-store/favorites-slice.ts` | 收藏（软删除）。 |
| `music-store/search-slice.ts` | 搜索状态（query/source/results/intent/loading）。 |
| `music-store/ui-slice.ts` | UI 设置：quality/searchSource/sourceConfigs、last*Tab 记忆、autoMatch* 开关与 `autoMatchContext`、proxyFallback、bilibili 元数据设置、背景模式/封面尺寸/圆角、音源标签、歌词对齐/字号/偏移、`carLyricEnabled`、`desktopLyricEnabled`+字号字色、playbackSpeed、isFullScreenPlayer。 |
| `music-store/download-settings-slice.ts` / `sleep-timer-slice.ts` | 下载设置（音质/嵌封面/嵌歌词/目录）、睡眠定时（时长/剩余/结束时间/播完当前停）。 |
| `music-store/shared.ts` | `cleanPlaylist`/`withMeta`/`clamp`/`shuffleArray` 等共享。 |
| `download-store.ts` | 下载记录与状态（`init()` 读 downloads.json）。 |
| `history-store.ts` | 播放历史（MAX_HISTORY 100）。 |
| `local-music-store.ts` | 本地音乐文件缓存。 |
| `source-quality-store.ts` | 各音源成功/失败计数（recent 滑动窗口 20 + fails 连续失败；动态评分：fails≥3 熔断 -50、成功率<0.4 降权 -20、否则奖励）。 |
| `sync-store.ts` | syncKey/lastSyncTime/version；**syncKey 透明 AES-GCM 加密存储**（`encryptedSyncStorage` 包装 idbStorage，其余字段明文）。 |
| `app-store.ts` | 应用级设置：enableUpdateNotify、allowSimultaneousPlayback（外部抢占音频焦点不暂停）、checkUpdate。 |
| `netease-store.ts` / `qq-store.ts` / `bilibili-store.ts` | 各音源登录态（cookie/token）。 |
| `offline-store.ts` | `OfflineTrackRecord`：stream-cache 快照（trackId→url，含 trackSource 防跨音源同 ID 误命中）。 |
| `podcast-store.ts` | 播客源与订阅（CRUD + resetDefaultRssSources）。 |
| `alist-store.ts` | Alist 服务器配置。 |
| `webdav-store.ts` | WebDAV 备份配置。 |
| `url-cache-store.ts` | 播放 URL 缓存（内存 TTL 15min；blob/capacitor/file/content 前缀不过期；兼容旧版纯字符串条目；`purgeDeadBlobEntries`）。 |
| `session/market-session.ts` | 市场会话（sessionStorage 持久化）：mineData、列表快照、搜索缓存、billboardDate、awardYears、订阅切换。 |

### 2.4 `src/lib/`（共享逻辑）

#### API 层 `lib/api/`
| 文件 | 作用 |
|---|---|
| `config.ts` | **平台检测入口**：`IS_NATIVE = Capacitor.isNativePlatform()`；`getApiUrl()`（默认 `https://otter-music.pages.dev`，支持 localStorage 自定义）；`ApiError`；`unwrap()` 统一 `{success,data,message}` 信封；`fetchWithTimeout()`（10s）；`getOrderedMusicApiUrls()`（GD 音乐台 API 顺序 + 失败冷却 5min，`markMusicApiUrlFailure/Success`）；`getProxyUrl()`/`isProxyUrl()`（防死循环）。新增 API 调用应复用此层。 |
| `sync.ts` / `update.ts` / `admin.ts` | 同步（/sync/v2 check/pull/pushAndPull，Bearer syncKey，clientVersion 乐观锁）、更新检查、管理面板 API（`credentials: "include"` Cookie 认证）。 |
| `podcast.ts` | 播客搜索（Apple iTunes 直连）、`parseXyzPid`、`resolveXyzPodcast`（小宇宙 `__NEXT_DATA__` 解析，xyzToRssXml 合成 RSS）、`resolvePodcastUrl`、`parsePodcastRss`（直连 HEAD 预检 3s + CapacitorHttp GET + retry，失败回退 `/podcast-api/rss` 代理，Feed 缓存 30min）。 |
| `index.ts` | re-export。 |

#### 音乐提供方框架 `lib/music-provider/`
| 文件 | 作用 |
|---|---|
| `interface.ts` | `IMusicProvider`：核心 `search`/`getUrl`/`getPic`/`getLyric` + 可选 `getSongDetail`/`getArtistDetail`/`getAlbumDetail`/`getComments`/`searchArtist`/`searchAlbum`（**必须实现 searchArtist/searchAlbum，最低委托 search**）+ 自动换源谓词/查询词/数量/打分器四组可选钩子。 |
| `types.ts` | `RawApiTrack`。 |
| `utils.ts` | `normalizeTrack`（pic_id/url_id/lyric_id `forceHttps`）、`isAbort`（按 name 判 AbortError，跨 realm 安全）、`requestMusicApiJSON`（GD Studio API 请求 + URL 故障转移，cookie 注入 `cookie:<source>` query）。 |
| `factory.ts` | `MusicProviderFactory` 单例注册表，按 source 返回 provider（all→Aggregate、_netease→NeteaseApi、local、podcast、alist、joox、kuwo、kugou、migu、netease、qq、bilibili、higequ、jamendo）。 |
| `base-provider.ts` | `BaseMusicProvider`：基于 GD Studio API 的音源基类，实现 search（retry 2 次 800ms 退避）/getUrl/getPic/getLyric/searchArtist/searchAlbum。 |
| `index.ts` | re-export。 |
| `providers/aggregate-provider.ts` | `AggregateProvider`：fan-out 所有启用音源搜索（排除 local/podcast/alist），`mergeAndSortTracks` 合并排序；getUrl/getPic/getLyric 返回 null。 |
| `providers/local-provider.ts` | 本地音乐 provider（getUrl→LocalMusicPlugin.getLocalFileUrl、getPic→getEmbeddedCover、getLyric→getEmbeddedLyrics；Web 端 Capacitor.convertFileSrc 直转）。 |
| `providers/podcast-provider.ts` | 播客 provider（getUrl 返回 url_id 直链，封面 pic_id，歌词 null）。 |
| `providers/alist-provider.ts` | Alist 文件 provider（track.id 前缀 `alist:<serverId>:<path>` 解析，getUrl 调 `/api/fs/get` 取 raw_url；search 返回空——需指定 server）。 |
| `providers/netease-provider.ts` / `netease-api-provider.ts` | 网易云（GD Studio 封装 / 官方 WEAPI API，`canUnlock = true`，详情/评论能力）。 |
| `providers/qq-api-provider.ts` | QQ 音乐（songmid 去 `qq_` 前缀，vkey 排序）。 |
| `providers/kugou-api-provider.ts` / `kuwo-provider.ts` / `migu-api-provider.ts` / `joox-provider.ts` | 各 GD Studio 系音源。kugou 为导入占位 provider（getUrl 返回 null）；kuwo/joox 为纯 BaseMusicProvider 子类。 |
| `providers/bilibili-api-provider.ts` | B站：搜索、音频 URL（写 audioFormatCache）、封面、歌词、自动换源谓词/查询/打分（getAutoMatchCount 40）。 |
| `providers/higequ-provider.ts` | Hi歌曲 HTML 抓取（单一 MP3 直链，br 不生效，getUrl/getPic/getLyric 统一走 getHigequSongDetail 播放页缓存）。 |
| `providers/jamendo-provider.ts` | Jamendo（免鉴权站点接口；直链确定性模板 `?trackid={id}&format=mp32`，零额外请求；无歌词）。 |

#### 各音源 API 客户端 `lib/<source>/`
| 文件 | 作用 |
|---|---|
| `netease/` | `netease-api.ts`（992 行，网易云 WEAPI/EAPI 客户端：搜索、URL（LEVEL_MAP 128k-999k 无损）、歌词、歌单、详情、评论、toplist、QR 登录、资料、订阅；dev+web 走 `/api/netease` Vite 代理；12s 超时；按 TTL 分级缓存；原生 CapacitorHttp 可读 Set-Cookie，Web 端 QR 校验走代理）、`netease-cats.ts`（分类体系）、`netease-normalize.ts`、`netease-models.ts`、`netease-raw-types.ts`、`netease-types.ts`。 |
| `qqmusic/` | `qqmusic-api.ts`（329 行，QQ 搜索/歌词/URL/vkey、歌单导入 parseQqMusicUrl）、`qqmusic-auth.ts`（登录 Cookie 解析 uin）。 |
| `bilibili/` | `bilibili-api.ts`（920 行：搜索、resolveBilibiliAudioUrl DASH→durl 降级、封面 blob 化、wbi 签名）、`bilibili-auth.ts`（nav 接口验证 Cookie）、`bilibili-cache.ts`（audioFormatCache）、`bilibili-match.ts`（createAutoMatchPredicate：连续重叠匹配）、`bilibili-native-player.ts`（原生代理服务器生命周期 ensureServerRunning 8s 超时）、`up-name-cache.ts`。 |
| `kugou/` / `kuwo/` / `migu/` / `higequ/` / `jamendo/` / `billboard/` / `awards/` / `apple-music/` / `alist/` / `webdav/` | 各音源/榜单/导入客户端。`apple-music/apple-playlist-importer.ts`（JSON-LD/`__INITIAL_STATE__` 解析导入 Apple Music 歌单）；`webdav/client.ts`（PUT/GET 备份，原生 CapacitorHttp 直连，Web 端 dev 走 `/api/webdav` 代理，CORS 失败给平台提示）。 |

#### 播放/音频/核心
| 文件 | 作用 |
|---|---|
| `music-api.ts` | `musicApi` 门面：`search`/`searchAll`/`searchBestMatch`（串行最佳匹配）/`getUrl`/`getPic`/`getLyric`/`getSearchSuggestions`，带缓存（URL 15min、其它 7d）。 |
| `audio-resolver.ts` | `resolveTrackUrl()`：解析最佳播放 URL（原生下载 → 内存缓存 → 离线 → 远程），forceRefresh 绕过缓存并回写 stream-cache 快照。 |
| `audio-match.ts` | `handleAutoMatch()`：聚合音源找免费替代，更新队列/歌单/收藏，清 URL 缓存。 |
| `lyrics.ts` | `parseSimpleLrc`/`parseLrc`（含翻译就近匹配）/`findActiveLyricIndex`（MATCH_TOLERANCE 0.5）。 |
| `cache-stats.ts` | 缓存统计与清理。 |
| `platform-detector.ts` | 从 URL host 识别平台（netease/qq/kugou/kuwo/migu/apple）。 |
| `safe-area.ts` | Android <15 顶部安全区 CSS 回退（探针元素量 env()，全 0 时按 screen.height-innerHeight 推算，兜底下限 44px）。 |
| `share-url.ts` | B站 track 规范分享链接（BV 号）。 |
| `crypto-storage.ts` | AES-GCM 设备密钥（`__oh_dk__` IndexedDB，失败回退内存）加密敏感字段。 |
| `logger.ts` | 结构化日志（级别、localStorage 持久化 MAX 100 条 2s 节流、window error、fetch/XHR 拦截、`initializeLogger`）。 |
| `sync.ts` | `checkAndSync()`：push/pull LWW 合并、乐观锁、409 重试（pull+合并+重推）、404 清配置、1h 本地节流。 |
| `storage-adapter.ts` | `idbStorage`：Zustand StateStorage 基于 IndexedDB（localStorage 自动迁移）。 |
| `storage-manager.ts` | `STORAGE_CONFIG`、`AppPaths`、下载记录文件、音频 MIME、文件名/路径构建。 |
| `navigation/netease-detail-navigation.ts` | 歌手专辑 Sheet 的 sessionStorage 恢复状态机。 |

#### 工具 `lib/utils/`
| 文件 | 作用 |
|---|---|
| `download.ts` | 下载逻辑（原生 Filesystem+FileTransfer vs Web download API；getCurrentPlayingUrl 复用播放 URL；音质降级重试 192/128；代理回退；ID3 嵌入）。 |
| `data-backup.ts` | 数据备份/恢复（版本化信封 serializeStoreData/validateBackupData/importStoreData）。 |
| `playlist-backup.ts` / `text-playlist-import.ts` | 歌单备份、文本 JSON 导入。 |
| `search-helper.ts` | `mergeAndSortTracks` 等搜索合并（getSourceRankScore 音源排序 + 意图加权）。 |
| `soda-color.ts` | 封面主色提取（k-means，汽水算法 PARAMS 拟合）。 |
| `rss-parser.ts` | RSS 解析（stripHtml/normalizeUrl）。 |
| `opml.ts` | OPML 播客导入（任意层级嵌套）。 |
| `music.ts` / `music-key.ts` | track 清洗（cleanTrack 去 variants/privilege）、去重（deduplicateTracks）、简繁转换匹配（zh-t2s-map）。 |
| `id3-embed.ts` | ID3 标签嵌入（browser-id3-writer，50MB 上限）。 |
| `audio-url.ts` / `blob-registry.ts` / `base64.ts` | URL 处理（normalizeAudioUrlForPlayback 代理包装）、blob 注册（`revokeAll`）、base64。 |
| `cache.ts` | `cachedFetch`（磁盘缓存 + swr mutate，cleanupCache 存储压力 0.8 阈值清理）。 |
| `toast.tsx` / `time.ts` / `format-date.ts` / `color.ts` / `sort-tracks.ts` / `filter-tracks.ts` / `quality.ts` / `index.ts` | 通用工具（cn/retry/processBatchIO/yieldToMain/throttle/processBatchCPU）。 |

### 2.5 `src/hooks/`（播放控制与应用行为）

| 文件 | 作用 |
|---|---|
| `useAudioElement.ts` | 创建 `audioRef`，同步 volume/speed。 |
| `useAudioTrackLoader.ts` | **核心加载器**：解析最佳 URL（本地→缓存→离线→远程）、代理回退（仅 mediaErrorCode===2 网络层失败）、自动换源恢复、单音源跳音质重载（`skipQualityReload` = local/bilibili/podcast/higequ/jamendo）、AUDIO_READY_TIMEOUT 8s、requestId 守卫。 |
| `useAudioPlaybackControl.ts` | 同步 isPlaying 与 audio play/pause。 |
| `useAudioEventHandlers.ts` | 挂全部 `<audio>` 事件：timeupdate 节流 1s、durationchange 网易云试听检测（30/45/60s 触发 autoMatch，MAX 3 次）、pause 200ms 确认 + allowSimultaneousPlayback 外部抢占恢复、error 时 incrementUrlRecoveryKey 触发恢复。 |
| `useAudioPreloader.ts` | 当前歌剩 10s 时预载下一首 URL（节流 1s，QQ 除外）。 |
| `useAudioAnalyzer.tsx` | 全局 AudioContext/AnalyserNode Provider（Context 传递）。 |
| `useAudioRouteSafety.ts` | 原生：音频路由丢失（蓝牙断连 ACTION_AUDIO_BECOMING_NOISY）时暂停。 |
| `useSeekHandler.ts` | 应用 store `seekTargetTime` 到 audio currentTime。 |
| `usePlayerActions.ts` | 当前歌分享/喜欢/长按处理（触摸/点击计时 500ms，模拟鼠标事件过滤 700ms 窗口）。 |
| `usePlayerUIState.ts` | 全屏播放器 UI 状态（歌词面板、抽屉、音质/倍速/睡眠开关）。 |
| `usePlayContextHandler.ts` / `usePlayHelper.ts` | onPlay 回调（当前歌 togglePlay 否则 playContext）、handlePlay/playAll、shuffle 起点（getPlayAllStartIndex）。 |
| `useCarLyric.ts` | 原生：当前歌词行写入 AVRCP TITLE（`MediaSession.setCarLyric`，需先过 `isCarLyricSupported()` 探测防同步 TypeError）。 |
| `useDesktopLyric.ts` | 原生：歌词行推送到 Android 悬浮窗（DesktopLyric 插件），前奏回退"歌名-歌手"，双击拉起设置消费。 |
| `useConfirm.tsx` | Promise 化确认弹窗（替代原生 confirm）。 |
| `useDetailPage.ts` | 通用详情页取数（loading/error/retry，AbortController）。 |
| `useImportPlaylist.ts` | 建歌单并一次性写入曲目。 |
| `useArtistAlbumSheet.ts` | 歌手/专辑 Sheet 开关、硬件返回拦截、sessionStorage 恢复。 |
| `useMusicCover.ts` | 经 `musicApi.getPic` 取封面，加载中/失败返回 null。 |
| `useCoverColors.ts` | 封面主色/背景色提取（soda-color，96×96 canvas 采样）。 |
| `useLandscapeMode.ts` | 横屏锁定（SENSOR_LANDSCAPE）、隐藏状态栏、退出栈接入。 |
| `useExitLayer.ts` | 统一退出栈 store（LIFO）：`push`/`pop`/`handleExit`/`isEmpty`。 |
| `useSleepTimer.ts` | 倒计时 + 10s 淡出（20 步，播完当前停选项）。 |
| `useMounted.ts` / `use-debounce.ts` / `use-mobile.ts` / `use-network-status.ts` | 挂载、防抖、移动端、网络状态。 |
| `use-offline-playlist.ts` | 聚合可离线曲目（下载>流缓存>本地），按 trackId 去重。 |
| `use-pagination.ts` | IntersectionObserver 无限滚动分页（含 restore）。 |
| `use-scroll-save.ts` | sessionStorage 保存/恢复滚动位置（rAF 重试 10 次）。 |
| `use-active-playlists.ts` / `use-aggregated-sources.ts` | 非删除歌单、聚合音源列表（排除 local/podcast/alist）。 |

### 2.6 `src/plugins/`（Capacitor 插件 TS 接口）

| 文件 | 作用 |
|---|---|
| `local-music/index.ts` | LocalMusicPlugin TS 接口：scanLocalMusic/scanAllStorage/getLocalFileUrl/getEmbeddedCover/getEmbeddedLyrics/deleteLocalMusic/排除目录管理/暗色模式。 |
| `bilibili-proxy/` | BilibiliProxyPlugin：startServer/stopServer/getProxyUrl/isRunning。 |
| `audio-route/` | AudioRoutePlugin：`audioRouteLost` 事件。 |
| `webview-login/` | WebViewLoginPlugin：登录弹窗 + cookie 轮询 + clearCookies。 |
| `desktop-lyric/` | DesktopLyricPlugin：show/hide/setLyric/setSize/setColor。 |

### 2.7 `src/components/`（UI 与页面）

#### 布局/页面
| 文件 | 作用 |
|---|---|
| `RootLayout.tsx` | 应用框架：底部导航 + MusicLayout + GlobalMusicPlayer + FullScreenPlayer(Suspense)；退出栈分发（backButton/Esc，ROOT_TAB_PATHS 原生 minimizeApp）；AudioAnalyzerProvider。 |
| `MusicLayout.tsx` / `MusicTabBar.tsx` | 音乐主布局（移动端 tab / 桌面浮动播放条）与底部 tab（发现/喜欢/我的）。 |
| `PageLayout.tsx` / `PageHeader.tsx` / `PageLoader.tsx` / `PageError.tsx` / `RouteErrorPage.tsx` | 页面骨架。 |
| `MusicSearchView.tsx` | 搜索页（聚合/单源切换、意图、搜索建议、歌单广场入口）。 |
| `FavoritesView.tsx` / `MinePage.tsx` / `HistoryPage.tsx` / `QueuePage.tsx` | 收藏/我的（歌单 CRUD + 离线歌单入口 + 播放角标）/历史/队列页。 |
| `MusicPlaylistView.tsx` / `PlaylistOperations.tsx` | 歌单详情（去重、封面设置、排序、AddByUrl）与操作菜单。 |
| `NeteaseDetail.tsx` | 网易云详情（耦合网易云 API，useArtistAlbumSheet 接入）。 |
| `LocalMusicPage.tsx` / `LocalMusicPermissionDialog.tsx` | 本地音乐页（MediaStore 扫描、mergeLocalMusicFiles）与权限弹窗。 |
| `SettingsPage.tsx` / `TrashPage.tsx` | 设置页（6 分组：常用/界面/账号数据/B站/高级/关于）、回收站（软删除恢复，7 天提示）。 |
| `FullScreenPlayer.tsx`（938 行） | 全屏播放器：BackgroundLayer 液体玻璃 memo 组件（SVG feTurbulence 扭曲、orb 动画、封面遮罩）、移动端 portal 滑入 + 桌面 Dialog 双栏、LandscapePlayer 覆盖、歌词/封面切换。 |
| `LandscapePlayer.tsx` | 横屏播放器（顶栏 3.5s 自动隐藏）。 |
| `GlobalMusicPlayer.tsx` / `MusicNowPlayingBar.tsx` | 全局播放器（挂全部播放 hooks + `<audio crossOrigin="anonymous">`）与迷你播放条（SVG 圆环进度 + WaveformCanvas mini）。 |
| `LyricsPanel.tsx` | 歌词面板（自动滚动、用户滚动 2s 恢复、基准线 seek、mask 渐隐）。 |
| `MusicTrackList.tsx` / `MusicTrackItem.tsx` / `MusicTrackVariants.tsx` / `MusicTrackMobileMenu.tsx` | 曲目列表（dnd-kit 排序 + 虚拟列表 ROW_HEIGHT 60 + 选择模式批量操作）/项（memo，VIP/付费徽章）/多音源变体/移动端菜单（歌手/专辑入口、详情路由导航、音源切换 Dialog、评论入口）。 |
| `MusicCover.tsx` / `PlaylistCover.tsx` / `PlayerTrackInfo.tsx` / `PlayerProgressBar.tsx` | 封面（预览退出栈接入、保存图片）、进度条、轨道信息。 |
| `PlayerQueueDrawer.tsx` / `MusicCommentsDrawer.tsx` / `AddToPlaylistDrawer.tsx` / `AddByUrlDrawer.tsx` / `PlaylistImportDrawer.tsx`（639 行） | 各类抽屉（队列/历史双 tab、评论、加入歌单、按 URL 添加、6 平台链接 + 文本 JSON 导入）。 |
| `SearchSuggestions.tsx` / `ArtistAlbumSheet.tsx` / `CommonDetailHeader.tsx` / `GenericDetailPage.tsx` | 搜索建议、歌手专辑 Sheet、详情头、通用详情。 |
| `Podcast/`（PodcastAdd 473 行/PodcastCard/PodcastDetailPage/PodcastEditDrawer/PodcastActionDrawer） | 播客模块（搜索/RSS/OPML 三模式订阅）。 |
| `PlaylistMarket/`（PlaylistMarket 438 行/PlaylistGrid/MineSection/PlaylistCategorySelector/Billboard*/AwardsSection/AlistSection/Alist/） | 歌单广场（分类栏 + MARKET_SECTIONS 分发 + usePagination + 快照恢复 + useScrollSave、我的、dnd-kit 分类排序、Billboard 榜单/历史周六日历、奖项、Alist 浏览器）。 |
| `BillboardChart.tsx` / `AwardsChart.tsx` / `BilibiliCollectionDetail.tsx` / `BilibiliArtistDetail.tsx` | 榜单与 B站详情页（占位 source:"all" 曲目，播放时自动换源）。 |
| `WaveformCanvas.tsx` | 波形画布（AnalyserNode 贝塞尔曲线，full/mini 两档）。 |
| `ThemeToggle.tsx` / `ErrorBoundary.tsx` / `DesktopSidebar.tsx` / `footer.tsx` | 主题切换、错误边界、桌面侧栏（240/64 折叠）、页脚。 |

#### `components/ui/`（shadcn/ui New York 原语）
button/card/dialog/drawer/dropdown-menu/popover/sheet/tabs/select/slider/switch/checkbox/label/input/textarea/table/tooltip/toggle/toggle-group/scroll-area/progress/skeleton/empty/avatar/badge/separator/spinner/marquee/native-theme-provider 等标准原语（native-theme-provider 含原生系统主题读取 + 主题偏好 Context）。

#### `components/settings/`（设置子组件）
SyncConfig/UpdateCheck/WebDavBackup/SleepTimerSetting/SleepTimerDrawer/StreamCacheSetting/QualitySelect/QualityDrawer/QqMusicLogin/NeteaseLogin（QR 扫码 + Cookie 双模式）/BilibiliLogin/AutoMatchSetting/AutoMatchSuffixSetting/CarLyricSetting/DesktopLyricSetting/LyricStyleSetting/FullScreenPlayerSetting/PlaybackSpeed*/Download*/DownloadDirectorySelect/AggregatedSourceSelect/ApiUrlConfig/IssueLogs（日志导出）/DataBackup/SettingItem 等。

#### `components/admin/` / `components/skeletons/`
`admin/AdminPage.tsx`（533 行，管理面板：adminListKeys 探测登录态、syncKey CRUD）；`skeletons/DetailSkeleton.tsx` 详情骨架屏。

### 2.8 `src/test/setup.ts`
Vitest 初始化：jest-dom、mock `window.matchMedia`。

---

## 3. `functions/`（Cloudflare Pages Hono 后端）

**入口链**：`[[path]].ts`（PagesFunction）→ `app.ts`（Hono）→ 各路由前缀。环境绑定：KV `oh_file_url`，可选 `PASSWORD`、`GITHUB_TOKEN`（`types/hono.ts`）。

| 文件 | 作用 |
|---|---|
| `app.ts` | Hono 应用工厂：日志 + CORS 中间件，挂载 `/auth` `/proxy` `/update` `/music-api` `/sync` `/sync/v2` `/podcast-api`，定义 `/health`，导出 `AppType`（RPC）。 |
| `[[path]].ts` | Pages 入口：Hono 未命中 404 时回退 Pages 静态/SPA（ASSET_EXT_RE 防 MIME 错误，避免 Hono 吞掉站点）。 |
| `middleware/auth.ts` | JWT(HS256/jose) 校验 auth cookie，白名单公开路径；用于管理端点。 |
| `middleware/cors.ts` | 动态 origin CORS，暴露 Range，1 天预检缓存。 |
| `routes/auth.ts` | `POST /auth/login`（密码 vs env.PASSWORD，7 天 JWT + HttpOnly SameSite=Lax Cookie）/ `POST /auth/logout`。 |
| `routes/proxy.ts` | `GET /proxy?url=`：通用代理，SSRF 递归防护（X-Otter-Proxy-Request + host 匹配）、头注入过滤、Range 透传、206 不缓存、下载 Content-Disposition。 |
| `routes/update.ts` | `GET /update/check` / `GET /update/download`：GitHub Releases 最新 APK 信息 + 下载代理（host 白名单，可选 GITHUB_TOKEN）。 |
| `routes/sync.ts` | v1：收藏/歌单同步入 KV，Bearer 鉴权，LWW 合并 + tombstone GC（7 天），管理 key CRUD。 |
| `routes/sync-v2.ts` | v2：deflate-raw 压缩（魔数 0x00/0x7a，<1024B 不压缩）+ 乐观锁 version，LWW + GC，同套管理端点。 |
| `routes/music.ts` | 主音乐入口：`source=_netease` 走本地网易云 handler，否则代理 `music-api.gdstudio.xyz`（Cache API 缓存），挂各 provider 子路由。 |
| `routes/api.ts` | re-export podcast router（`/podcast-api`）。 |
| `routes/music/netease.ts`（600 行） | 网易云全 API 面：QR 登录、资料、歌单、URL/歌词、搜索、toplist、专辑/歌手、评论、订阅、resolve。 |
| `routes/music/qqmusic.ts` / `kugou.ts` / `kuwo.ts` / `migu.ts` / `bilibili.ts` / `billboard.ts` | 各音源路由（搜索/URL/封面/合集/榜单）。 |
| `routes/podcast/rss.ts` | `GET /podcast-api/rss/`：抓取 + SAX 流解析 RSS（≤20 集），Cache API 缓存。 |
| `utils/response.ts` | `ok`/`fail` 信封 + RFC5987 Content-Disposition。 |
| `utils/auth.ts` | `signJWT`/`verifyJWT`（HS256，7 天，subject admin）。 |
| `utils/cache.ts` | Cache API 封装（file 7d / thumb 1d / api 1h）。 |
| `utils/kv.ts` | KV JSON 助手。 |
| `utils/proxy/`（index.ts / headers.ts / fetch.ts） | `proxyGet`、请求/响应头白名单、`safeFetch` SSRF 防护（localhost/RFC1918/link-local/.local 阻断，60s 超时）。 |
| `utils/rss/`（types/utils/fetcher/parser） | RSS 类型、HTML 清洗、SAX 流解析（15s 超时，CF cacheTtl 10min）。 |
| `utils/music/` | 各音源服务端客户端：`netease-api.ts`（488 行 WEAPI）、`netease-handler.ts`（Meting 适配）、`qqmusic-api.ts`（vkey 排序）、`kugou-api.ts`（服务端设备注册，全局缓存 deviceMid）、`kuwo-api.ts`、`migu-api.ts`（短链解析）、`billboard-api.ts`（榜单抓取白名单 11 个 slug）、`bilibili-api.ts`（cid 解析）。 |
| `types/hono.ts` / `types/index.ts` | `Env` 契约；CF 配置常量（KV 名、store 键）。 |

---

## 4. `shared/`（`@otter-music/shared`，前后端共享）

| 文件 | 作用 |
|---|---|
| `src/index.ts` | 包入口 re-export（types + utils）。 |
| `src/types/music.ts` | 核心类型：`MusicTrack`、`MusicSource`（33 个音源标识）、`Playlist`、`SongLyric`、`SearchPageResult`、`MergedMusicTrack`、`SearchIntent`、`SourceConfig`、`DEFAULT_SOURCE_CONFIGS`、`searchOptions`、`sourceLabels`、`sourceBadgeStyles`。 |
| `src/types/music-platforms.ts` | 各音源平台类型定义（12.7KB）。 |
| `src/types/netease.ts` | 网易云原始响应类型。 |
| `src/types/podcast.ts` / `sync.ts` / `billboard.ts` / `alist.ts` | 播客/同步（SYNC_KEY_PREFIX、SyncKeyMetadata）/榜单/Alist 类型。 |
| `src/utils/index.ts` / `url.ts` | 共享工具、`forceHttps`、`normalizeResourceUrl`。 |
| `src/utils/music/` | 共享音乐工具：`netease-crypto.ts`（WEAPI/EAPI 签名，node-forge 动态 import 懒加载拆 chunk）、`netease-api.ts`（requestWeapi/crossFetch/buildCookie）、`qqmusic.ts`、`kugou.ts`（设备注册）、`kuwo.ts`、`migu.ts`、`bilibili.ts`（wbi 签名、路径构建、响应解析）。 |

---

## 5. `android/`（Capacitor Android 工程）

| 文件 | 作用 |
|---|---|
| `build.gradle` | 顶层：compileSdk/targetSdk 36，minSdk 24，AGP 8.13.0。 |
| `app/build.gradle` | 应用模块：`com.otterhub.music`，versionCode 65/versionName 2.7.9，release minify+shrink，Java 21，APK 命名 `otter-music-v{ver}-{type}.apk`。 |
| `app/src/main/AndroidManifest.xml` | 权限：前台媒体服务+WAKE_LOCK、通知、本地媒体读取（READ_MEDIA_AUDIO + maxSdk 32 旧存储权限 + MANAGE_EXTERNAL_STORAGE minSdk 30）、INTERNET、SYSTEM_ALERT_WINDOW（悬浮窗）；MainActivity 声明（singleTop、configChanges 含 uiMode）。 |
| `app/src/main/java/com/otterhub/music/MainActivity.java` | BridgeActivity：注册 5 个自定义插件、Android 15+ edge-to-edge、瞬时系统栏行为、横屏改写为 SENSOR_LANDSCAPE、暗色模式转发 LocalMusicPlugin。 |
| `LocalMusicPlugin.java`（885 行） | 本地音乐：MediaStore 扫描/全存储递归扫描、getLocalFileUrl、内嵌封面（base64）、ID3v2 USLT 歌词、删除（RecoverableSecurityException 重试）、排除目录管理、暗色模式。 |
| `BilibiliProxyPlugin.java` + `BilibiliProxyServer.java` | NanoHTTPD 本地代理（端口 8765）：`/proxy?url=&bvid=`，桌面 UA + Range 透传 + CORS，供 WebView 音频元素使用。 |
| `AudioRoutePlugin.java` | `ACTION_AUDIO_BECOMING_NOISY` 广播 → `audioRouteLost` 事件（TIRAMISU 起 RECEIVER_NOT_EXPORTED）。 |
| `WebViewLoginPlugin.java` | 全屏 WebView 登录：cookie 轮询（successKey，1s 间隔）、非 http scheme 放行、clearCookies。 |
| `DesktopLyricPlugin.java`（581 行） | 悬浮窗歌词：TYPE_APPLICATION_OVERLAY、拖拽、双击开设置、三击隐藏、生命周期自动隐藏。 |
| `patches/@jofr+capacitor-media-session+4.0.0.patch` | 媒体会话原生实现（MediaSessionPlugin/Service/Callback + 车机歌词 setCarLyric + 通知按钮图标），patch-package 固化。 |

---

## 6. 数据流总览

```
React 页面 → musicApi (lib/music-api.ts)
   → MusicProviderFactory → 各 Provider（netease/qq/bilibili/...）
      → lib/<source>/*-api.ts（WEAPI/vkey 直连）或 GD Studio API（config.ts 排序 + 失败冷却）
         → 失败回退 functions 代理（/music-api、/proxy）
   → useAudioTrackLoader 解析 URL → <audio> 播放
      → useAudioEventHandlers 驱动 music-store（playback-slice）
      → MediaSession（通知/锁屏）+ useCarLyric（车机 TITLE）+ DesktopLyric（悬浮窗）
持久化：Zustand persist → idbStorage（IndexedDB），敏感字段 crypto-storage AES-GCM
同步：sync-store → functions /sync/v2（KV，压缩 + LWW）
原生能力：LocalMusic/BilibiliProxy/AudioRoute/WebViewLogin/DesktopLyric 插件
```

---

## 7. 核验覆盖说明

- 已逐一打开核验：全部架构主线文件（约 150 个，见会话记录），含全部 store、lib、hooks、组件主线、functions 后端、shared、android 插件接口。
- 发现 1 处与原计划副本不一致：`src/types/index.ts` 仅导出 `GithubUrl`，共享类型重导出在 `src/types/music.ts`（见 2.2 节 [修正] 标注）。
- 未逐个打开（约 100 个薄层/标准件）：`src/components/ui/*`（29 个 shadcn 标准原语）、`src/components/settings/` 剩余同构 SettingItem 包装、测试文件（`*.test.ts(x)`）、`LocalMusicPlugin.java`/`DesktopLyricPlugin.java` 原生实现细节（AGENTS.md 已固化职责契约）、`netease-api.ts` 404-992 行业务函数段（按函数名确认职责）。这些不影响架构结论。
