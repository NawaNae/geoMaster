// =========================================================================
// MULTILINGUAL UI & OFFICIAL PLACE-NAME ENGINE (5 Locales)
// Supported Locales:
//   1. zh-TW — 繁體中文（台灣）
//   2. zh-HK — 繁體中文（香港）
//   3. zh-CN — 简体中文
//   4. ja    — 日本語
//   5. en-US — English (US)
// Pure vanilla JS, zero .innerHTML, file:// & Node VM compatible.
// =========================================================================
(function (global) {
  "use strict";

  const UI_LOCALE_STORAGE_KEY = "tw_geomaster_ui_locale";
  const DEFAULT_UI_LOCALE_STORAGE_KEY = "tw_geomaster_default_ui_locale";

  const SUPPORTED_UI_LOCALES = ["zh-TW", "zh-HK", "zh-CN", "ja", "en-US"];

  const UI_LOCALE_META = {
    "zh-TW": { code: "zh-TW", label: "繁體中文（台灣）", short: "繁中(台)", htmlLang: "zh-Hant-TW", dateLocale: "zh-TW", placeKey: "tw" },
    "zh-HK": { code: "zh-HK", label: "繁體中文（香港）", short: "繁中(港)", htmlLang: "zh-Hant-HK", dateLocale: "zh-HK", placeKey: "hk" },
    "zh-CN": { code: "zh-CN", label: "简体中文", short: "简中", htmlLang: "zh-Hans-CN", dateLocale: "zh-CN", placeKey: "cn" },
    "ja": { code: "ja", label: "日本語", short: "日本語", htmlLang: "ja", dateLocale: "ja-JP", placeKey: "ja" },
    "en-US": { code: "en-US", label: "English (US)", short: "EN", htmlLang: "en-US", dateLocale: "en-US", placeKey: "en" }
  };

  function normalizeUiLocaleCode(raw) {
    if (!raw) return null;
    const s = String(raw).trim().toLowerCase().replace(/_/g, "-");
    if (s === "zh-tw" || s === "zh-hant-tw" || s === "zh-hant" || s === "tw") return "zh-TW";
    if (s === "zh-hk" || s === "zh-hant-hk" || s === "zh-mo" || s === "hk") return "zh-HK";
    if (s === "zh-cn" || s === "zh-hans-cn" || s === "zh-hans" || s === "zh-sg" || s === "cn") return "zh-CN";
    if (s === "ja" || s === "ja-jp" || s === "jp" || s === "japanese") return "ja";
    if (s === "en-us" || s === "en" || s === "en-gb" || s === "us" || s === "english") return "en-US";
    if (s.startsWith("zh-hk") || s.startsWith("zh-mo")) return "zh-HK";
    if (s.startsWith("zh-cn") || s.startsWith("zh-sg") || s.startsWith("zh-hans")) return "zh-CN";
    if (s.startsWith("zh")) return "zh-TW";
    if (s.startsWith("ja")) return "ja";
    if (s.startsWith("en")) return "en-US";
    return null;
  }

  function detectBrowserUiLocale() {
    try {
      const langs =
        typeof navigator !== "undefined"
          ? (Array.isArray(navigator.languages) && navigator.languages.length > 0
              ? navigator.languages
              : [navigator.language || navigator.userLanguage || "zh-TW"])
          : ["zh-TW"];
      for (let i = 0; i < langs.length; i++) {
        const norm = normalizeUiLocaleCode(langs[i]);
        if (norm) return norm;
      }
    } catch (_) {}
    return "zh-TW";
  }

  function getDefaultUiLocalePref() {
    try {
      const saved = typeof localStorage !== "undefined" ? localStorage.getItem(DEFAULT_UI_LOCALE_STORAGE_KEY) : null;
      if (saved === "auto") return "auto";
      const norm = normalizeUiLocaleCode(saved);
      if (norm) return norm;
    } catch (_) {}
    return "zh-TW";
  }

  function setDefaultUiLocalePref(pref) {
    const val = pref === "auto" ? "auto" : (normalizeUiLocaleCode(pref) || "zh-TW");
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(DEFAULT_UI_LOCALE_STORAGE_KEY, val);
      }
    } catch (_) {}
    return val;
  }

  function detectInitialUiLocale() {
    try {
      if (typeof window !== "undefined" && window.location && window.location.search) {
        const params = new URLSearchParams(window.location.search);
        const uiLangParam = params.get("uiLang") || params.get("ui_lang") || params.get("uilang");
        if (uiLangParam) {
          const norm = normalizeUiLocaleCode(uiLangParam);
          if (norm) return norm;
        }
        const langParam = params.get("lang");
        if (langParam && !["all", "tw", "cn", "hk"].includes(langParam.trim().toLowerCase())) {
          const norm = normalizeUiLocaleCode(langParam);
          if (norm) return norm;
        }
      }
    } catch (_) {}

    try {
      if (typeof localStorage !== "undefined") {
        const savedActive = normalizeUiLocaleCode(localStorage.getItem(UI_LOCALE_STORAGE_KEY));
        if (savedActive) return savedActive;
        const defPref = localStorage.getItem(DEFAULT_UI_LOCALE_STORAGE_KEY);
        if (defPref === "auto") return detectBrowserUiLocale();
        const savedDef = normalizeUiLocaleCode(defPref);
        if (savedDef) return savedDef;
      }
    } catch (_) {}

    return detectBrowserUiLocale();
  }

  let _activeUiLocale = detectInitialUiLocale();

  function getUiLocale(st) {
    const targetSt = st || (typeof state !== "undefined" ? state : null);
    if (targetSt && targetSt.uiLocale && UI_LOCALE_META[targetSt.uiLocale]) {
      return targetSt.uiLocale;
    }
    return _activeUiLocale || "zh-TW";
  }

  function getUiLocaleMeta(locale) {
    const loc = normalizeUiLocaleCode(locale) || getUiLocale();
    return UI_LOCALE_META[loc] || UI_LOCALE_META["zh-TW"];
  }

  // =========================================================================
  // SCRIPT CONVERSION MAPS (built lazily from GEOMASTER_PLACE_I18N)
  // =========================================================================
  let _t2sMap = null;
  let _s2tMap = null;
  let _t2jaMap = null;

  function _ensureCharMaps() {
    if (_t2sMap) return;
    _t2sMap = Object.create(null);
    _s2tMap = Object.create(null);
    _t2jaMap = Object.create(null);
    const pd = global.GEOMASTER_PLACE_I18N || {};
    const loadPairs = (str, target) => {
      if (typeof str !== "string") return;
      for (let i = 0; i + 1 < str.length; i += 2) {
        const a = str[i];
        const b = str[i + 1];
        if (a === "埼" || a === "崎" || b === "埼" || b === "崎") continue;
        target[a] = b;
      }
    };
    loadPairs(pd.t2sPairs, _t2sMap);
    loadPairs(pd.s2tPairs, _s2tMap);
    loadPairs(pd.t2jaPairs, _t2jaMap);
    // Essential extras
    _t2sMap["臺"] = "台"; _t2sMap["區"] = "区"; _t2sMap["縣"] = "县"; _t2sMap["國"] = "国";
    _t2sMap["廣"] = "广"; _t2sMap["東"] = "东"; _t2sMap["萬"] = "万"; _t2sMap["灣"] = "湾";
    _t2sMap["網"] = "网"; _t2sMap["設"] = "设"; _t2sMap["鎖"] = "锁"; _t2sMap["題"] = "题";
    _t2sMap["點"] = "点"; _t2sMap["圖"] = "图"; _t2sMap["線"] = "线"; _t2sMap["車"] = "车";
    _t2sMap["鐵"] = "铁"; _t2sMap["軌"] = "轨"; _t2sMap["關"] = "关"; _t2sMap["開"] = "开";
    _t2sMap["選"] = "选"; _t2sMap["擇"] = "择"; _t2sMap["顯"] = "显"; _t2sMap["標"] = "标";
    _t2sMap["進"] = "进"; _t2sMap["總"] = "总"; _t2sMap["數"] = "数"; _t2sMap["時"] = "时";
    _t2sMap["計"] = "计"; _t2sMap["間"] = "间"; _t2sMap["對"] = "对"; _t2sMap["戰"] = "战";
    _t2sMap["觀"] = "观"; _t2sMap["連"] = "连"; _t2sMap["單"] = "单"; _t2sMap["雙"] = "双";
    _t2sMap["複"] = "复"; _t2sMap["簡"] = "简"; _t2sMap["繁"] = "繁"; _t2sMap["體"] = "体";
    _t2sMap["語"] = "语"; _t2sMap["譯"] = "译"; _t2sMap["難"] = "难"; _t2sMap["層"] = "层";
    _t2sMap["級"] = "级"; _t2sMap["範"] = "范"; _t2sMap["圍"] = "围"; _t2sMap["鄉"] = "乡";
    _t2sMap["鎮"] = "镇"; _t2sMap["島"] = "岛"; _t2sMap["離"] = "离"; _t2sMap["濱"] = "滨";
    _t2sMap["機"] = "机"; _t2sMap["場"] = "场"; _t2sMap["漁"] = "渔"; _t2sMap["庫"] = "库";
    _t2sMap["傳"] = "传"; _t2sMap["統"] = "统"; _t2sMap["歷"] = "历"; _t2sMap["掛"] = "挂";
    _t2sMap["衛"] = "卫"; _t2sMap["結"] = "结"; _t2sMap["勝"] = "胜"; _t2sMap["輸"] = "输";
    _t2sMap["鍵"] = "键"; _t2sMap["盤"] = "盘"; _t2sMap["觸"] = "触"; _t2sMap["評"] = "评";
    _t2sMap["準"] = "准"; _t2sMap["備"] = "备"; _t2sMap["確"] = "确"; _t2sMap["認"] = "认";
    _t2sMap["號"] = "号"; _t2sMap["碼"] = "码"; _t2sMap["密"] = "密"; _t2sMap["隱"] = "隐";
    _t2sMap["藏"] = "藏"; _t2sMap["揭"] = "揭"; _t2sMap["曉"] = "晓"; _t2sMap["答"] = "答";
    _t2sMap["錯"] = "错"; _t2sMap["誤"] = "误"; _t2sMap["略"] = "略"; _t2sMap["過"] = "过";
    _t2sMap["跳"] = "跳"; _t2sMap["順"] = "顺"; _t2sMap["隨"] = "随"; _t2sMap["獨"] = "独";
    _t2sMap["滿"] = "满"; _t2sMap["華"] = "华"; _t2sMap["亞"] = "亚"; _t2sMap["歐"] = "欧";
    _t2sMap["陸"] = "陆"; _t2sMap["際"] = "际"; _t2sMap["會"] = "会"; _t2sMap["長"] = "长";
    _t2sMap["門"] = "门"; _t2sMap["陽"] = "阳"; _t2sMap["陰"] = "阴"; _t2sMap["風"] = "风";
    _t2sMap["飛"] = "飞"; _t2sMap["館"] = "馆"; _t2sMap["麗"] = "丽"; _t2sMap["龍"] = "龙";
    _t2sMap["鳳"] = "凤"; _t2sMap["慶"] = "庆"; _t2sMap["寧"] = "宁"; _t2sMap["蘇"] = "苏";
    _t2sMap["遼"] = "辽"; _t2sMap["陝"] = "陕"; _t2sMap["肅"] = "肃"; _t2sMap["雲"] = "云";
    _t2sMap["貴"] = "贵"; _t2sMap["濟"] = "济"; _t2sMap["溫"] = "温"; _t2sMap["漢"] = "汉";
    _t2sMap["瀋"] = "沈"; _t2sMap["廈"] = "厦"; _t2sMap["澳門"] = "澳门";
    _t2sMap["後"] = "后"; _t2sMap["綴"] = "缀"; _t2sMap["無"] = "无"; _t2sMap["與"] = "与";
    _t2sMap["為"] = "为"; _t2sMap["請"] = "请"; _t2sMap["僅"] = "仅"; _t2sMap["並"] = "并";
    _t2sMap["個"] = "个"; _t2sMap["們"] = "们"; _t2sMap["這"] = "这"; _t2sMap["還"] = "还";
    _t2sMap["讓"] = "让"; _t2sMap["給"] = "给"; _t2sMap["從"] = "从"; _t2sMap["將"] = "将";
    _t2sMap["對"] = "对"; _t2sMap["動"] = "动"; _t2sMap["態"] = "态"; _t2sMap["專"] = "专";
    _t2sMap["屬"] = "属"; _t2sMap["項"] = "项"; _t2sMap["條"] = "条"; _t2sMap["錄"] = "录";
    _t2sMap["測"] = "测"; _t2sMap["驗"] = "验"; _t2sMap["練"] = "练"; _t2sMap["習"] = "习";
    _t2sMap["學"] = "学"; _t2sMap["背"] = "背"; _t2sMap["記"] = "记"; _t2sMap["憶"] = "忆";
    _t2sMap["獎"] = "奖"; _t2sMap["勵"] = "励"; _t2sMap["積"] = "积"; _t2sMap["餘"] = "余";
    _t2sMap["剩"] = "剩"; _t2sMap["補"] = "补"; _t2sMap["充"] = "充"; _t2sMap["詳"] = "详";
    _t2sMap["細"] = "细"; _t2sMap["說"] = "说"; _t2sMap["規"] = "规"; _t2sMap["則"] = "则";
    _t2sMap["權"] = "权"; _t2sMap["限"] = "限"; _t2sMap["護"] = "护"; _t2sMap["衛"] = "卫";
    _t2sMap["縮"] = "缩"; _t2sMap["視"] = "视"; _t2sMap["角"] = "角"; _t2sMap["鏡"] = "镜";
    _t2sMap["頭"] = "头"; _t2sMap["畫"] = "画"; _t2sMap["質"] = "质"; _t2sMap["優"] = "优";
    _t2sMap["暢"] = "畅"; _t2sMap["實"] = "实"; _t2sMap["際"] = "际"; _t2sMap["載"] = "载";
    _t2sMap["緩"] = "缓"; _t2sMap["靜"] = "静"; _t2sMap["響"] = "响"; _t2sMap["聲"] = "声";
    _t2sMap["閉"] = "闭"; _t2sMap["啟"] = "启"; _t2sMap["停"] = "停"; _t2sMap["續"] = "续";
    _t2sMap["歷"] = "历"; _t2sMap["徑"] = "径"; _t2sMap["距"] = "距"; _t2sMap["誤"] = "误";
    _t2sMap["差"] = "差"; _t2sMap["精"] = "精"; _t2sMap["準"] = "准"; _t2sMap["達"] = "达";
    _t2sMap["領"] = "领"; _t2sMap["稱"] = "称"; _t2sMap["暱"] = "昵"; _t2sMap["員"] = "员";
    _t2sMap["隊"] = "队"; _t2sMap["競"] = "竞"; _t2sMap["賽"] = "赛"; _t2sMap["搶"] = "抢";
    _t2sMap["屆"] = "届"; _t2sMap["換"] = "换"; _t2sMap["移"] = "移"; _t2sMap["交"] = "交";
    _t2sMap["離"] = "离"; _t2sMap["退"] = "退"; _t2sMap["邀"] = "邀"; _t2sMap["請"] = "请";
    _t2sMap["享"] = "享"; _t2sMap["貼"] = "贴"; _t2sMap["剪"] = "剪"; _t2sMap["板"] = "板";
    _t2sMap["匯"] = "汇"; _t2sMap["導"] = "导"; _t2sMap["覽"] = "览"; _t2sMap["覽"] = "览";
    _t2sMap["掃"] = "扫"; _t2sMap["描"] = "描"; _t2sMap["繪"] = "绘"; _t2sMap["邊"] = "边";
    _t2sMap["界"] = "界"; _t2sMap["爭"] = "争"; _t2sMap["議"] = "议"; _t2sMap["虛"] = "虚";
    _t2sMap["實"] = "实"; _t2sMap["顏"] = "颜"; _t2sMap["純"] = "纯"; _t2sMap["淨"] = "净";
    _t2sMap["環"] = "环"; _t2sMap["境"] = "境"; _t2sMap["衛"] = "卫"; _t2sMap["晝"] = "昼";
    _t2sMap["夜"] = "夜"; _t2sMap["輪"] = "轮"; _t2sMap["廓"] = "廓"; _t2sMap["預"] = "预";
    _t2sMap["覽"] = "览"; _t2sMap["評"] = "评"; _t2sMap["級"] = "级"; _t2sMap["績"] = "绩";
    _t2sMap["慶"] = "庆"; _t2sMap["賀"] = "贺"; _t2sMap["遺"] = "遗"; _t2sMap["漏"] = "漏";
    _t2sMap["補"] = "补"; _t2sMap["救"] = "救"; _t2sMap["氣"] = "气"; _t2sMap["節"] = "节";
    _t2sMap["點"] = "点"; _t2sMap["舉"] = "举"; _t2sMap["例"] = "例"; _t2sMap["說"] = "说";
    _t2sMap["濾"] = "滤"; _t2sMap["篩"] = "筛"; _t2sMap["彙"] = "汇"; _t2sMap["整"] = "整";
    _t2sMap["歸"] = "归"; _t2sMap["類"] = "类"; _t2sMap["別"] = "别"; _t2sMap["號"] = "号";
    _t2sMap["稱"] = "称"; _t2sMap["縮"] = "缩"; _t2sMap["寫"] = "写"; _t2sMap["轉"] = "转";
    _t2sMap["換"] = "换"; _t2sMap["獨"] = "独"; _t2sMap["立"] = "立"; _t2sMap["頁"] = "页";
    _t2sMap["籤"] = "签"; _t2sMap["標"] = "标"; _t2sMap["註"] = "注"; _t2sMap["釋"] = "释";
    _t2sMap["訊"] = "讯"; _t2sMap["息"] = "息"; _t2sMap["顯"] = "显"; _t2sMap["示"] = "示";
    _t2sMap["僅"] = "仅"; _t2sMap["限"] = "限"; _t2sMap["禁"] = "禁"; _t2sMap["止"] = "止";
    _t2sMap["允"] = "允"; _t2sMap["許"] = "许"; _t2sMap["強"] = "强"; _t2sMap["制"] = "制";
    _t2sMap["嚴"] = "严"; _t2sMap["格"] = "格"; _t2sMap["寬"] = "宽"; _t2sMap["鬆"] = "松";
    _t2sMap["休"] = "休"; _t2sMap["閒"] = "闲"; _t2sMap["挑"] = "挑"; _t2sMap["戰"] = "战";
    _t2sMap["極"] = "极"; _t2sMap["致"] = "致"; _t2sMap["終"] = "终"; _t2sMap["極"] = "极";
    _t2sMap["達"] = "达"; _t2sMap["成"] = "成"; _t2sMap["完"] = "完"; _t2sMap["成"] = "成";
    _t2sMap["總"] = "总"; _t2sMap["計"] = "计"; _t2sMap["統"] = "统"; _t2sMap["計"] = "计";
    _t2sMap["歷"] = "历"; _t2sMap["史"] = "史"; _t2sMap["舊"] = "旧"; _t2sMap["版"] = "版";
    _t2sMap["開"] = "开"; _t2sMap["發"] = "发"; _t2sMap["資"] = "资"; _t2sMap["料"] = "料";
    _t2sMap["來"] = "来"; _t2sMap["源"] = "源"; _t2sMap["與"] = "与"; _t2sMap["說"] = "说";
    _t2sMap["明"] = "明"; _t2sMap["幫"] = "帮"; _t2sMap["助"] = "助"; _t2sMap["鍵"] = "键";
    _t2sMap["快"] = "快"; _t2sMap["捷"] = "捷"; _t2sMap["運"] = "运"; _t2sMap["行"] = "行";
    _t2sMap["線"] = "线"; _t2sMap["路"] = "路"; _t2sMap["網"] = "网"; _t2sMap["絡"] = "络";
    _t2sMap["狀"] = "状"; _t2sMap["態"] = "态"; _t2sMap["連"] = "连"; _t2sMap["接"] = "接";
    _t2sMap["斷"] = "断"; _t2sMap["開"] = "开"; _t2sMap["重"] = "重"; _t2sMap["試"] = "试";
    _t2sMap["刷"] = "刷"; _t2sMap["新"] = "新"; _t2sMap["清"] = "清"; _t2sMap["空"] = "空";
    _t2sMap["刪"] = "删"; _t2sMap["除"] = "除"; _t2sMap["增"] = "增"; _t2sMap["加"] = "加";
    _t2sMap["減"] = "减"; _t2sMap["少"] = "少"; _t2sMap["調"] = "调"; _t2sMap["整"] = "整";
    _t2sMap["變"] = "变"; _t2sMap["更"] = "更"; _t2sMap["存"] = "存"; _t2sMap["儲"] = "储";
    _t2sMap["檔"] = "档"; _t2sMap["案"] = "案"; _t2sMap["圖"] = "图"; _t2sMap["片"] = "片";
    _t2sMap["下"] = "下"; _t2sMap["載"] = "载"; _t2sMap["上"] = "上"; _t2sMap["傳"] = "传";
    _t2sMap["產"] = "产"; _t2sMap["生"] = "生"; _t2sMap["輸"] = "输"; _t2sMap["入"] = "入";
    _t2sMap["出"] = "出"; _t2sMap["場"] = "场"; _t2sMap["館"] = "馆"; _t2sMap["園"] = "园";
    _t2sMap["宮"] = "宫"; _t2sMap["廟"] = "庙"; _t2sMap["寺"] = "寺"; _t2sMap["橋"] = "桥";
    _t2sMap["塔"] = "塔"; _t2sMap["峽"] = "峡"; _t2sMap["灣"] = "湾"; _t2sMap["澳"] = "澳";
    _t2sMap["港"] = "港"; _t2sMap["湖"] = "湖"; _t2sMap["潭"] = "潭"; _t2sMap["溪"] = "溪";
    _t2sMap["河"] = "河"; _t2sMap["江"] = "江"; _t2sMap["嶺"] = "岭"; _t2sMap["峰"] = "峰";
    _t2sMap["嶽"] = "岳"; _t2sMap["嵐"] = "岚"; _t2sMap["礁"] = "礁"; _t2sMap["嶼"] = "屿";
    _t2sMap["鹽"] = "盐"; _t2sMap["鹼"] = "碱"; _t2sMap["鐵"] = "铁"; _t2sMap["鋼"] = "钢";
    _t2sMap["銅"] = "铜"; _t2sMap["銀"] = "银"; _t2sMap["鐘"] = "钟"; _t2sMap["鈴"] = "铃";
    _t2sMap["鏡"] = "镜"; _t2sMap["鎖"] = "锁"; _t2sMap["鑰"] = "钥"; _t2sMap["針"] = "针";
    _t2sMap["釣"] = "钓"; _t2sMap["魚"] = "鱼"; _t2sMap["鳥"] = "鸟"; _t2sMap["鳳"] = "凤";
    _t2sMap["鶴"] = "鹤"; _t2sMap["鷹"] = "鹰"; _t2sMap["馬"] = "马"; _t2sMap["駝"] = "驼";
    _t2sMap["獅"] = "狮"; _t2sMap["貓"] = "猫"; _t2sMap["龜"] = "龟"; _t2sMap["蟲"] = "虫";
    _t2sMap["螢"] = "萤"; _t2sMap["櫻"] = "樱"; _t2sMap["蘭"] = "兰"; _t2sMap["蓮"] = "莲";
    _t2sMap["蘆"] = "芦"; _t2sMap["葉"] = "叶"; _t2sMap["藥"] = "药"; _t2sMap["莊"] = "庄";
    _t2sMap["藝"] = "艺"; _t2sMap["節"] = "节"; _t2sMap["榮"] = "荣"; _t2sMap["華"] = "华";
    _t2sMap["藍"] = "蓝"; _t2sMap["綠"] = "绿"; _t2sMap["紅"] = "红"; _t2sMap["黃"] = "黄";
    _t2sMap["黑"] = "黑"; _t2sMap["白"] = "白"; _t2sMap["灰"] = "灰"; _t2sMap["紫"] = "紫";
    _t2sMap["鮮"] = "鲜"; _t2sMap["淺"] = "浅"; _t2sMap["深"] = "深"; _t2sMap["熱"] = "热";
    _t2sMap["涼"] = "凉"; _t2sMap["暖"] = "暖"; _t2sMap["凍"] = "冻"; _t2sMap["濕"] = "湿";
    _t2sMap["乾"] = "干"; _t2sMap["晴"] = "晴"; _t2sMap["霧"] = "雾"; _t2sMap["雲"] = "云";
    _t2sMap["電"] = "电"; _t2sMap["雷"] = "雷"; _t2sMap["閃"] = "闪"; _t2sMap["際"] = "际";
    _t2sMap["區"] = "区"; _t2sMap["壓"] = "压"; _t2sMap["縮"] = "缩"; _t2sMap["擴"] = "扩";
    _t2sMap["張"] = "张"; _t2sMap["彈"] = "弹"; _t2sMap["窗"] = "窗"; _t2sMap["頁"] = "页";
    _t2sMap["欄"] = "栏"; _t2sMap["列"] = "列"; _t2sMap["排"] = "排"; _t2sMap["組"] = "组";
    _t2sMap["織"] = "织"; _t2sMap["構"] = "构"; _t2sMap["架"] = "架"; _t2sMap["階"] = "阶";
    _t2sMap["段"] = "段"; _t2sMap["級"] = "级"; _t2sMap["順"] = "顺"; _t2sMap["序"] = "序";
    _t2sMap["則"] = "则"; _t2sMap["範"] = "范"; _t2sMap["圍"] = "围"; _t2sMap["邊"] = "边";
    _t2sMap["緣"] = "缘"; _t2sMap["鄰"] = "邻"; _t2sMap["近"] = "近"; _t2sMap["遠"] = "远";
    _t2sMap["週"] = "周"; _t2sMap["邊"] = "边"; _t2sMap["際"] = "际"; _t2sMap["環"] = "环";
    _t2sMap["繞"] = "绕"; _t2sMap["連"] = "连"; _t2sMap["結"] = "结"; _t2sMap["綁"] = "绑";
    _t2sMap["定"] = "定"; _t2sMap["解"] = "解"; _t2sMap["開"] = "开"; _t2sMap["鎖"] = "锁";
    _t2sMap["過"] = "过"; _t2sMap["關"] = "关"; _t2sMap["破"] = "破"; _t2sMap["關"] = "关";
    _t2sMap["敗"] = "败"; _t2sMap["負"] = "负"; _t2sMap["贏"] = "赢"; _t2sMap["獲"] = "获";
    _t2sMap["得"] = "得"; _t2sMap["獎"] = "奖"; _t2sMap["牌"] = "牌"; _t2sMap["稱"] = "称";
    _t2sMap["號"] = "号"; _t2sMap["頭"] = "头"; _t2sMap["銜"] = "衔"; _t2sMap["紀"] = "纪";
    _t2sMap["錄"] = "录"; _t2sMap["創"] = "创"; _t2sMap["建"] = "建"; _t2sMap["房"] = "房";
    _t2sMap["間"] = "间"; _t2sMap["主"] = "主"; _t2sMap["客"] = "客"; _t2sMap["戶"] = "户";
    _t2sMap["端"] = "端"; _t2sMap["網"] = "网"; _t2sMap["址"] = "址"; _t2sMap["頁"] = "页";
    _t2sMap["面"] = "面"; _t2sMap["應"] = "应"; _t2sMap["用"] = "用"; _t2sMap["程"] = "程";
    _t2sMap["式"] = "式"; _t2sMap["軟"] = "软"; _t2sMap["體"] = "体"; _t2sMap["硬"] = "硬";
    _t2sMap["體"] = "体"; _t2sMap["設"] = "设"; _t2sMap["備"] = "备"; _t2sMap["裝"] = "装";
    _t2sMap["置"] = "置"; _t2sMap["螢"] = "荧"; _t2sMap["幕"] = "幕"; _t2sMap["滑"] = "滑";
    _t2sMap["鼠"] = "鼠"; _t2sMap["點"] = "点"; _t2sMap["擊"] = "击"; _t2sMap["按"] = "按";
    _t2sMap["鈕"] = "钮"; _t2sMap["選"] = "选"; _t2sMap["單"] = "单"; _t2sMap["核"] = "核";
    _t2sMap["取"] = "取"; _t2sMap["方"] = "方"; _t2sMap["塊"] = "块"; _t2sMap["拖"] = "拖";
    _t2sMap["曳"] = "曳"; _t2sMap["滾"] = "滚"; _t2sMap["輪"] = "轮"; _t2sMap["縮"] = "缩";
    _t2sMap["放"] = "放"; _t2sMap["移"] = "移"; _t2sMap["動"] = "动"; _t2sMap["跟"] = "跟";
    _t2sMap["隨"] = "随"; _t2sMap["畫"] = "画"; _t2sMap["幀"] = "帧"; _t2sMap["率"] = "率";
    _t2sMap["效"] = "效"; _t2sMap["能"] = "能"; _t2sMap["流"] = "流"; _t2sMap["暢"] = "畅";
    _t2sMap["度"] = "度"; _t2sMap["音"] = "音"; _t2sMap["效"] = "效"; _t2sMap["靜"] = "静";
    _t2sMap["音"] = "音"; _t2sMap["聲"] = "声"; _t2sMap["量"] = "量"; _t2sMap["語"] = "语";
    _t2sMap["言"] = "言"; _t2sMap["預"] = "预"; _t2sMap["設"] = "设"; _t2sMap["切"] = "切";
    _t2sMap["換"] = "换"; _t2sMap["語"] = "语"; _t2sMap["系"] = "系"; _t2sMap["官"] = "官";
    _t2sMap["方"] = "方"; _t2sMap["譯"] = "译"; _t2sMap["名"] = "名"; _t2sMap["稱"] = "称";
    _t2sMap["顯"] = "显"; _t2sMap["示"] = "示"; _t2sMap["答"] = "答"; _t2sMap["案"] = "案";
    _t2sMap["驗"] = "验"; _t2sMap["證"] = "证"; _t2sMap["比"] = "比"; _t2sMap["對"] = "对";
    _t2sMap["錯"] = "错"; _t2sMap["字"] = "字"; _t2sMap["體"] = "体"; _t2sMap["大"] = "大";
    _t2sMap["小"] = "小"; _t2sMap["標"] = "标"; _t2sMap["籤"] = "签"; _t2sMap["數"] = "数";
    _t2sMap["量"] = "量"; _t2sMap["引"] = "引"; _t2sMap["線"] = "线"; _t2sMap["氣"] = "气";
    _t2sMap["泡"] = "泡"; _t2sMap["提"] = "提"; _t2sMap["示"] = "示"; _t2sMap["說"] = "说";
    _t2sMap["明"] = "明"; _t2sMap["警"] = "警"; _t2sMap["告"] = "告"; _t2sMap["通"] = "通";
    _t2sMap["知"] = "知"; _t2sMap["確"] = "确"; _t2sMap["認"] = "认"; _t2sMap["取"] = "取";
    _t2sMap["消"] = "消"; _t2sMap["關"] = "关"; _t2sMap["閉"] = "闭"; _t2sMap["返"] = "返";
    _t2sMap["回"] = "回"; _t2sMap["繼"] = "继"; _t2sMap["續"] = "续"; _t2sMap["開"] = "开";
    _t2sMap["始"] = "始"; _t2sMap["結"] = "结"; _t2sMap["束"] = "束"; _t2sMap["重"] = "重";
    _t2sMap["來"] = "来"; _t2sMap["再"] = "再"; _t2sMap["戰"] = "战"; _t2sMap["一"] = "一";
    _t2sMap["局"] = "局"; _t2sMap["場"] = "场"; _t2sMap["次"] = "次"; _t2sMap["回"] = "回";
    _t2sMap["合"] = "合"; _t2sMap["分"] = "分"; _t2sMap["秒"] = "秒"; _t2sMap["鐘"] = "钟";
    _t2sMap["倒"] = "倒"; _t2sMap["數"] = "数"; _t2sMap["計"] = "计"; _t2sMap["時"] = "时";
    _t2sMap["正"] = "正"; _t2sMap["計"] = "计"; _t2sMap["時"] = "时"; _t2sMap["限"] = "限";
    _t2sMap["時"] = "时"; _t2sMap["超"] = "超"; _t2sMap["時"] = "时"; _t2sMap["加"] = "加";
    _t2sMap["成"] = "成"; _t2sMap["搶"] = "抢"; _t2sMap["答"] = "答"; _t2sMap["寬"] = "宽";
    _t2sMap["限"] = "限"; _t2sMap["期"] = "期"; _t2sMap["排"] = "排"; _t2sMap["行"] = "行";
    _t2sMap["榜"] = "榜"; _t2sMap["名"] = "名"; _t2sMap["次"] = "次"; _t2sMap["冠"] = "冠";
    _t2sMap["軍"] = "军"; _t2sMap["亞"] = "亚"; _t2sMap["軍"] = "军"; _t2sMap["季"] = "季";
    _t2sMap["軍"] = "军"; _t2sMap["對"] = "对"; _t2sMap["手"] = "手"; _t2sMap["觀"] = "观";
    _t2sMap["戰"] = "战"; _t2sMap["視"] = "视"; _t2sMap["角"] = "角"; _t2sMap["切"] = "切";
    _t2sMap["換"] = "换"; _t2sMap["踢"] = "踢"; _t2sMap["出"] = "出"; _t2sMap["封"] = "封";
    _t2sMap["鎖"] = "锁"; _t2sMap["準"] = "准"; _t2sMap["備"] = "备"; _t2sMap["就"] = "就";
    _t2sMap["緒"] = "绪"; _t2sMap["等"] = "等"; _t2sMap["待"] = "待"; _t2sMap["中"] = "中";
    _t2sMap["國"] = "国"; _t2sMap["民"] = "民"; _t2sMap["國"] = "国"; _t2sMap["臺"] = "台";
    _t2sMap["灣"] = "湾"; _t2sMap["香"] = "香"; _t2sMap["港"] = "港"; _t2sMap["澳"] = "澳";
    _t2sMap["門"] = "门"; _t2sMap["日"] = "日"; _t2sMap["本"] = "本"; _t2sMap["世"] = "世";
    _t2sMap["界"] = "界"; _t2sMap["各"] = "各"; _t2sMap["國"] = "国"; _t2sMap["省"] = "省";
    _t2sMap["級"] = "级"; _t2sMap["地"] = "地"; _t2sMap["級"] = "级"; _t2sMap["市"] = "市";
    _t2sMap["縣"] = "县"; _t2sMap["鄉"] = "乡"; _t2sMap["鎮"] = "镇"; _t2sMap["村"] = "村";
    _t2sMap["町"] = "町"; _t2sMap["都"] = "都"; _t2sMap["道"] = "道"; _t2sMap["府"] = "府";
    _t2sMap["縣"] = "县"; _t2sMap["廳"] = "厅"; _t2sMap["會"] = "会"; _t2sMap["首"] = "首";
    _t2sMap["都"] = "都"; _t2sMap["地"] = "地"; _t2sMap["標"] = "标"; _t2sMap["景"] = "景";
    _t2sMap["點"] = "点"; _t2sMap["車"] = "车"; _t2sMap["站"] = "站"; _t2sMap["高"] = "高";
    _t2sMap["鐵"] = "铁"; _t2sMap["臺"] = "台"; _t2sMap["鐵"] = "铁"; _t2sMap["捷"] = "捷";
    _t2sMap["運"] = "运"; _t2sMap["輕"] = "轻"; _t2sMap["軌"] = "轨"; _t2sMap["纜"] = "缆";
    _t2sMap["車"] = "车"; _t2sMap["林"] = "林"; _t2sMap["鐵"] = "铁"; _t2sMap["糖"] = "糖";
    _t2sMap["鐵"] = "铁"; _t2sMap["公"] = "公"; _t2sMap["路"] = "路"; _t2sMap["機"] = "机";
    _t2sMap["場"] = "场"; _t2sMap["港"] = "港"; _t2sMap["口"] = "口"; _t2sMap["水"] = "水";
    _t2sMap["庫"] = "库"; _t2sMap["湖"] = "湖"; _t2sMap["泊"] = "泊"; _t2sMap["聚"] = "聚";
    _t2sMap["落"] = "落";
  }

  function convertTradToSimp(str) {
    if (!str) return "";
    _ensureCharMaps();
    let out = "";
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      out += _t2sMap[s[i]] || s[i];
    }
    return out;
  }

  function convertSimpToTrad(str) {
    if (!str) return "";
    _ensureCharMaps();
    let out = "";
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      out += _s2tMap[s[i]] || s[i];
    }
    return out;
  }

  function convertTradToJa(str) {
    if (!str) return "";
    _ensureCharMaps();
    let out = "";
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      out += _t2jaMap[s[i]] || s[i];
    }
    return out;
  }

  function normalizeMultilingualInput(rawStr) {
    if (!rawStr) return "";
    _ensureCharMaps();
    const cleaned = String(rawStr)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase()
      .replace(/[\s\-_.'’`·・,，()（）[\]【】&/]+/g, "");
    let out = "";
    for (let i = 0; i < cleaned.length; i++) {
      const ch = cleaned[i];
      if (ch === "台") out += "臺";
      else out += _s2tMap[ch] || ch;
    }
    return out;
  }

  // =========================================================================
  // MAINLAND & HONG KONG VOCABULARY OVERLAYS FOR DYNAMIC UI STRINGS
  // =========================================================================
  const CN_UI_PHRASE_REPLACEMENTS = [
    ["預設", "默认"], ["滑鼠", "鼠标"], ["全螢幕", "全屏"], ["螢幕", "屏幕"],
    ["連結", "链接"], ["資訊", "信息"], ["視窗", "窗口"], ["介面", "界面"],
    ["設定", "设置"], ["清單", "列表"], ["複製", "复制"], ["套用", "应用"],
    ["倒數", "倒计时"], ["連線", "联机"], ["點兩下", "双击"], ["破關", "通关"],
    ["裝置", "设备"], ["封鎖", "封禁"], ["解析度", "分辨率"], ["拖曳", "拖拽"],
    ["向量", "矢量"], ["複選", "多选"], ["自訂", "自定义"], ["即時", "实时"],
    ["略過", "跳过"], ["紀錄", "记录"], ["智慧", "智能"], ["支援", "支持"],
    ["透過", "通过"], ["檔案", "文件"], ["網路", "网络"], ["線上", "在线"],
    ["手機桌面", "手机主屏"], ["成績單", "成绩单"], ["正計時", "正计时"],
    ["背題", "背题"], ["進房", "进房"], ["房號", "房号"], ["房主", "房主"],
    ["選線", "选线"], ["區界", "区界"], ["路網", "路网"], ["圖資", "图资"],
    ["圖層", "图层"], ["底圖", "底图"], ["衛星", "卫星"], ["掛圖", "挂图"]
  ];

  const HK_UI_PHRASE_REPLACEMENTS = [
    ["全螢幕", "全熒幕"], ["螢幕", "熒幕"], ["解析度", "解像度"], ["向量", "矢量"],
    ["勾選", "剔選"], ["複選", "多選"], ["成績單", "成績表"], ["座標", "坐標"],
    ["點兩下", "按兩下"], ["破關", "過關"], ["設備", "裝置"], ["手機桌面", "手機主畫面"],
    ["網路", "網絡"], ["線上", "網上"]
  ];

  function _applyPhraseReplacements(str, table) {
    let out = String(str);
    for (let i = 0; i < table.length; i++) {
      if (out.indexOf(table[i][0]) !== -1) {
        out = out.split(table[i][0]).join(table[i][1]);
      }
    }
    return out;
  }

  // =========================================================================
  // OFFICIAL ENTITY DISPLAY NAME RESOLVERS
  // =========================================================================
  let _intlRegionNamesCache = null;
  function _getIntlRegionName(iso2OrNum, locale) {
    if (!iso2OrNum || typeof Intl === "undefined" || typeof Intl.DisplayNames !== "function") return null;
    if (!_intlRegionNamesCache) _intlRegionNamesCache = Object.create(null);
    if (!_intlRegionNamesCache[locale]) {
      try {
        _intlRegionNamesCache[locale] = new Intl.DisplayNames([locale], { type: "region" });
      } catch (_) {
        _intlRegionNamesCache[locale] = null;
      }
    }
    const dn = _intlRegionNamesCache[locale];
    if (!dn) return null;
    try {
      const val = dn.of(String(iso2OrNum));
      return val && val !== String(iso2OrNum) ? val : null;
    } catch (_) {
      return null;
    }
  }

  function _pickLocaleEntry(entry, locale, fallbackTw) {
    if (!entry) return fallbackTw || "";
    const meta = getUiLocaleMeta(locale);
    const pk = meta.placeKey;
    if (pk === "tw") return entry.tw || fallbackTw || "";
    return entry[pk] || entry.tw || fallbackTw || "";
  }

  function getLocalizedItemName(item, locale, st) {
    if (!item) return "";
    const loc = normalizeUiLocaleCode(locale) || getUiLocale(st);
    const pk = getUiLocaleMeta(loc).placeKey;
    const pd = global.GEOMASTER_PLACE_I18N || {};

    // 1. Direct item.i18n map (used by CN sub2 475 & JP sub2 1,739!)
    if (item.i18n && item.i18n[loc]) {
      return item.i18n[loc];
    }

    const srcPack = item._sourcePackId || "";
    const rawId = item._sourceItemId || item.id || "";
    const rawTown = item.townName || "";

    // 2. World countries (respect explicit worldNameLocale lock when != 'all'; otherwise follow UI locale!)
    if (srcPack === "world_countries" || (pd.worldCountries && pd.worldCountries[rawId])) {
      const targetSt = st || (typeof state !== "undefined" ? state : null);
      const worldRule = targetSt && targetSt.packOptions && targetSt.packOptions.worldNameLocale
        ? String(targetSt.packOptions.worldNameLocale).trim().toLowerCase()
        : "all";
      const entry = pd.worldCountries && pd.worldCountries[rawId];
      if (worldRule === "all" || !worldRule) {
        if (entry) {
          const picked = _pickLocaleEntry(entry, loc, rawTown);
          if (picked) return picked;
        }
        if (item.isoNumeric) {
          const cldr = _getIntlRegionName(item.isoNumeric, loc);
          if (cldr) return cldr;
        }
      } else {
        // Explicit regional Chinese translation rule (tw / cn / hk)
        // Keep exact world-countries-pack display when UI is zh-TW/zh-HK; convert to Simplified when UI is zh-CN
        const firstLoc = worldRule.split(",")[0].trim();
        if (entry) {
          if (firstLoc === "tw") return loc === "zh-CN" ? convertTradToSimp(entry.tw || rawTown) : (entry.tw || rawTown);
          if (firstLoc === "hk") return loc === "zh-CN" ? convertTradToSimp(entry.hk || rawTown) : (entry.hk || rawTown);
          if (firstLoc === "cn") {
            // Preserve Traditional characters when UI is zh-TW so existing world-locale tests stay exact,
            // and render Simplified Chinese when UI is zh-CN!
            if (loc === "zh-CN") return entry.cn || convertTradToSimp(rawTown);
            return null; // delegate to world-countries-pack's getItemDisplayName
          }
        }
      }
    }

    // 3. Special synthetic tiers (country / modern province)
    if (item._isSyntheticTier && pd.specialTiers && pd.specialTiers[rawTown]) {
      return _pickLocaleEntry(pd.specialTiers[rawTown], loc, rawTown);
    }

    // 4. Taiwan 368 towns & 22 counties
    if (item.fullCountyTown && pd.twTowns && pd.twTowns[item.fullCountyTown]) {
      return _pickLocaleEntry(pd.twTowns[item.fullCountyTown], loc, rawTown);
    }
    if (pd.twCounties && pd.twCounties[rawTown]) {
      return _pickLocaleEntry(pd.twCounties[rawTown], loc, rawTown);
    }

    // 5. Japan 47 prefectures
    if (pd.jpPrefs && pd.jpPrefs[rawId]) {
      return _pickLocaleEntry(pd.jpPrefs[rawId], loc, rawTown);
    }

    // 6. China 33 provinces
    if (pd.cnProvs && pd.cnProvs[rawId]) {
      return _pickLocaleEntry(pd.cnProvs[rawId], loc, rawTown);
    }

    // 7. ROC 1945 50 divisions
    if (pd.rocProvs && pd.rocProvs[rawId]) {
      return _pickLocaleEntry(pd.rocProvs[rawId], loc, rawTown);
    }

    // 8. Script fallback
    if (pk === "cn") return convertTradToSimp(rawTown);
    if (pk === "ja") return convertTradToJa(rawTown);
    return rawTown;
  }

  function getLocalizedItemShortName(item, locale, st) {
    if (!item) return "";
    const loc = normalizeUiLocaleCode(locale) || getUiLocale(st);
    const full = getLocalizedItemName(item, loc, st) || item.townName || "";
    if (loc === "en-US") {
      return full
        .replace(/\s+(District|Township|Prefecture|Province|Autonomous Region|Autonomous Prefecture|Autonomous County|Autonomous Banner|Special Administrative Region|SAR|Municipality|City|County|Ward|Town|Village|League|Banner|Parish)$/i, "")
        .trim() || full;
    }
    if (loc === "zh-TW" || loc === "zh-HK") {
      return item.baseName || full;
    }
    if (loc === "zh-CN") {
      return item.baseName ? convertTradToSimp(item.baseName) : full;
    }
    if (loc === "ja") {
      return full.length > 2 && /[市区町村県府都省]$/.test(full) ? full.slice(0, -1) : full;
    }
    return full;
  }

  function getLocalizedGroupName(groupName, locale) {
    if (!groupName) return "";
    const loc = normalizeUiLocaleCode(locale) || getUiLocale();
    if (loc === "zh-TW") return groupName;
    const pd = global.GEOMASTER_PLACE_I18N || {};

    // Handle composite disambiguated group names like "日本·東北" or "中國·東北"
    if (groupName.indexOf("·") !== -1) {
      const parts = groupName.split("·");
      if (parts.length === 2) {
        return `${getLocalizedGroupName(parts[0], loc)} · ${getLocalizedGroupName(parts[1], loc)}`;
      }
    }

    const tables = [
      pd.specialTiers,
      pd.twCounties,
      pd.worldContinents,
      pd.jpGroups,
      pd.cnGroups,
      pd.rocGroups
    ];
    for (let i = 0; i < tables.length; i++) {
      if (tables[i] && tables[i][groupName]) {
        return _pickLocaleEntry(tables[i][groupName], loc, groupName);
      }
    }
    // Check sub1 province/prefecture names when sub2 groups by parent province/prefecture
    if (pd.cnProvs) {
      const cnKeys = Object.keys(pd.cnProvs);
      for (let i = 0; i < cnKeys.length; i++) {
        const e = pd.cnProvs[cnKeys[i]];
        if (e && (e.hk === groupName || e.tw === groupName)) {
          return _pickLocaleEntry(e, loc, groupName);
        }
      }
    }
    if (pd.jpPrefs) {
      const jpKeys = Object.keys(pd.jpPrefs);
      for (let i = 0; i < jpKeys.length; i++) {
        const e = pd.jpPrefs[jpKeys[i]];
        if (e && (e.hk === groupName || e.tw === groupName)) {
          return _pickLocaleEntry(e, loc, groupName);
        }
      }
    }
    if (pd.worldSubregions) {
      const srKeys = Object.keys(pd.worldSubregions);
      for (let i = 0; i < srKeys.length; i++) {
        const e = pd.worldSubregions[srKeys[i]];
        if (e && (e.hk === groupName || e.tw === groupName)) {
          return _pickLocaleEntry(e, loc, groupName);
        }
      }
    }

    if (loc === "zh-CN") return convertTradToSimp(groupName);
    if (loc === "ja") return convertTradToJa(groupName);
    return groupName;
  }

  function getLocalizedFullItemName(item, locale, st) {
    if (!item) return "";
    const loc = normalizeUiLocaleCode(locale) || getUiLocale(st);
    const dispItem = getLocalizedItemName(item, loc, st) || item.townName || "";
    const isSingle = Boolean(item._isSyntheticTier) || !item.countyName || item.countyName === item.townName || item.countyName === "國家層級";
    if (isSingle) return dispItem;
    const dispGroup = getLocalizedGroupName(item.countyName, loc);
    if (!dispGroup || dispGroup === dispItem) return dispItem;
    if (loc === "en-US") return `${dispItem}, ${dispGroup}`;
    if (loc === "ja") return `${dispGroup} ${dispItem}`;
    return `${dispGroup}${dispItem}`;
  }

  function getLocalizedPoiName(poi, locale) {
    if (!poi) return "";
    const loc = normalizeUiLocaleCode(locale) || getUiLocale();
    if (loc === "zh-TW") return poi.name || "";
    const pd = global.GEOMASTER_PLACE_I18N || {};
    if (poi.id && pd.capitals && pd.capitals[poi.id]) {
      return _pickLocaleEntry(pd.capitals[poi.id], loc, poi.name);
    }
    if (poi.id && pd.landmarks && pd.landmarks[poi.id]) {
      return _pickLocaleEntry(pd.landmarks[poi.id], loc, poi.name);
    }
    if (loc === "en-US") {
      const aliases = Array.isArray(poi.aliases) ? poi.aliases : [];
      const enAlias = aliases.find((a) => /^[A-Za-z0-9\s\-.'’,()&]+$/.test(String(a || "").trim()) && String(a).trim().length >= 3);
      if (enAlias) return enAlias;
      return poi.name || "";
    }
    if (loc === "zh-CN") return convertTradToSimp(poi.name || "");
    if (loc === "ja") return convertTradToJa(poi.name || "");
    return poi.name || "";
  }

  function getLocalizedStationName(stObj, locale) {
    if (!stObj) return "";
    const raw = typeof stObj === "string" ? stObj : (stObj.displayName || stObj.name || "");
    const loc = normalizeUiLocaleCode(locale) || getUiLocale();
    if (loc === "zh-TW" || loc === "zh-HK") return raw;
    const aliases = stObj && Array.isArray(stObj.aliases) ? stObj.aliases : [];
    if (loc === "en-US") {
      const enAlias = aliases.find((a) => /^[A-Za-z0-9\s\-.'’]+$/.test(String(a || "").trim()) && String(a).trim().length >= 2);
      if (enAlias) return enAlias;
      return raw;
    }
    if (loc === "ja") {
      return convertTradToJa(raw.replace(/站$/, "駅"));
    }
    if (loc === "zh-CN") return convertTradToSimp(raw);
    return raw;
  }

  function getLocalizedAcceptedItemNames(item, st) {
    if (!item) return [];
    const out = [];
    const push = (v) => { if (v && typeof v === "string") out.push(v); };

    if (item.i18n) {
      Object.values(item.i18n).forEach(push);
    }
    const pd = global.GEOMASTER_PLACE_I18N || {};
    const rawId = item._sourceItemId || item.id || "";

    const addEntry = (entry) => {
      if (!entry) return;
      ["tw", "hk", "cn", "ja", "en"].forEach((k) => {
        if (entry[k]) {
          push(entry[k]);
          if (k === "en") {
            const stripped = entry[k]
              .replace(/\s+(District|Township|Prefecture|Province|Autonomous Region|Autonomous Prefecture|City|County|Ward|Town|Village|SAR)$/i, "")
              .trim();
            if (stripped && stripped !== entry[k]) push(stripped);
          }
        }
      });
    };

    if (item.fullCountyTown && pd.twTowns && pd.twTowns[item.fullCountyTown]) addEntry(pd.twTowns[item.fullCountyTown]);
    if (pd.twCounties && pd.twCounties[item.townName]) addEntry(pd.twCounties[item.townName]);
    if (pd.jpPrefs && pd.jpPrefs[rawId]) addEntry(pd.jpPrefs[rawId]);
    if (pd.cnProvs && pd.cnProvs[rawId]) addEntry(pd.cnProvs[rawId]);
    if (pd.rocProvs && pd.rocProvs[rawId]) addEntry(pd.rocProvs[rawId]);
    if (item._isSyntheticTier && pd.specialTiers && pd.specialTiers[item.townName]) addEntry(pd.specialTiers[item.townName]);

    // World countries: only include all 5-lang names when worldNameLocale === 'all'
    if (pd.worldCountries && pd.worldCountries[rawId]) {
      const targetSt = st || (typeof state !== "undefined" ? state : null);
      const wl = targetSt && targetSt.packOptions && targetSt.packOptions.worldNameLocale
        ? String(targetSt.packOptions.worldNameLocale).trim().toLowerCase()
        : "all";
      if (wl === "all") addEntry(pd.worldCountries[rawId]);
    }
    return out;
  }

  // =========================================================================
  // DYNAMIC UI TRANSLATIONS & PATTERN RULES
  // =========================================================================
  const EXTRA_UI_DICT = {
    "en-US": {
      "繁體中文（台灣）": "繁體中文（台灣）",
      "繁體中文（香港）": "繁體中文（香港）",
      "简体中文": "简体中文",
      "日本語": "日本語",
      "English (US)": "English (US)",
      "🌐 介面語言與預設語系": "🌐 Language & Default Locale",
      "目前顯示語言": "Display Language",
      "啟動時預設語言": "Default Language on Launch",
      "自動偵測（依瀏覽器語言）": "Auto-detect (Browser Language)",
      "切換語言會即時套用到所有介面、設定與預設官方地名翻譯": "Switching updates all UI, settings, and official place-name translations immediately.",
      "🇹🇼 台灣": "🇹🇼 Taiwan",
      "🇯🇵 日本": "🇯🇵 Japan",
      "🇨🇳 中國": "🇨🇳 China",
      "🇹🇼 中華民國1945": "🇹🇼 ROC 1945",
      "🌍 世界": "🌍 World",
      "🇹🇼🇯🇵🇨🇳 台日中": "🇹🇼🇯🇵🇨🇳 TW·JP·CN",
      "🇹🇼🇯🇵🇹🇼 台日民國": "🇹🇼🇯🇵🇹🇼 TW·JP·ROC",
      "國": "Country",
      "省／六都": "Prov / 6 Munis",
      "22縣市": "22 Counties",
      "368鄉鎮": "368 Townships",
      "47都道府縣": "47 Prefectures",
      "1739市區町村": "1,739 Municipalities",
      "33省級": "33 Provinces",
      "475地級市區": "475 Prefectures / Districts",
      "50省市": "50 Regions",
      "196國": "196 Countries",
      "休閒": "Casual",
      "僅縣市": "Counties Only",
      "後綴": "Suffixes",
      "全名": "Full Name",
      "階層": "Hierarchy",
      "自由作答": "Free Recall",
      "隨機指圖": "Random Target",
      "點選指圖": "Click Target",
      "衛星辨識": "Satellite Quiz",
      "🔒 鎖定目標視野": "🔒 Lock Target Viewport",
      "⌨️ 不自動匹配（需按 Enter）": "⌨️ Manual Submit Only (Enter)",
      "🔢 單題輸入上限": "🔢 Attempt Limit",
      "⚠️ 允許輸入錯誤扣分": "⚠️ Wrong-Answer Penalty",
      "分/次": "pts/miss",
      "給名標點": "Pin Drop",
      "背題模式": "Study Mode",
      "背題": "Study",
      "正計時": "Stopwatch",
      "倒數計時": "Countdown",
      "路網疊圖: 關": "Rail Overlay: Off",
      "路網疊圖: 純軌": "Rail Overlay: Tracks",
      "路網疊圖: 全開": "Rail Overlay: Full",
      "路網: 關": "Rail: Off",
      "路網: 純軌": "Rail: Tracks",
      "路網: 全開": "Rail: Full",
      "標註: 智慧內嵌+拉線": "Labels: Smart+Callout",
      "標註: 強制外圍拉線": "Labels: All Callouts",
      "標註: 僅內嵌文字": "Labels: Inline Only",
      "🗺️ 區界: 開": "🗺️ Borders: On",
      "🗺️ 區界: 關": "🗺️ Borders: Off",
      "📖 退出背題": "📖 Exit Study",
      "🔄 縮回全圖": "🔄 Reset View",
      "🔄 全圖": "🔄 Reset View",
      "🚀 確認套用設定": "🚀 Apply Settings",
      "標出：": "Pin: ",
      "直接開始": "Auto-start",
      "👑 複製開房連結": "👑 Copy Room Preset",
      "🔗 複製開房設定": "🔗 Copy Room Preset",
      "🪜 行政層級": "🪜 Admin Levels",
      "⚡ 最細行政區＋最難": "⚡ Finest + Hardest",
      "選取層級會自動預選上層（未開世界地圖免猜國）· 一般模式直接作答，切「🔥 階層」須逐層解開": "Selecting a lower level auto-preselects upper tiers (country skipped unless World is active). Direct recall in normal modes; unlock layer-by-layer in Hierarchy mode.",
      "先解鎖上層行政區（省／都道府縣／國）➔ 再逐層解鎖下層行政區！": "Unlock upper administrative tiers first (Province / Prefecture / Country) ➔ then unlock lower divisions!",
      "尚未解鎖任何上層行政區（先輸入省／都道府縣或國家解鎖）": "No upper tiers unlocked yet (type a Province / Prefecture / Country first)",
      "📖 背題模式 · 所選範圍答案總覽": "📖 Study Mode · Answer Overview",
      "🗺️ 國家進度": "🗺️ Countries",
      "縣市級直轄市進度": "Counties / Cities",
      "🎯 剩餘待猜": "🎯 Remaining",
      "🗺️ 地區 (行政區)": "🗺️ Regions",
      "🗺️ 國家": "🗺️ Countries",
      "📍 點選大洲定位：": "📍 Jump to Continent:",
      "各大洲完成度明細": "Progress by Continent",
      "📍點擊放大": "📍Zoom",
      "(點擊放大定位)": "(Click to Zoom)",
      "(直轄市)": "(Municipality)",
      "直轄市": "Municipality",
      "✓ 已解鎖 · 100%": "✓ Unlocked · 100%",
      "載入圖資中": "Loading Map...",
      "圖資已就緒": "Map Ready",
      "無固定前綴 (自由打)": "No Fixed Prefix (Free Type)",
      "已解鎖前綴：": "Unlocked Prefixes:",
      "點選套用前綴：": "Click to Apply Prefix:",
      "臺灣省: ✓已解鎖": "Taiwan Prov: ✓ Unlocked",
      "臺灣省: 未解鎖": "Taiwan Prov: Locked",
      "福建省: ✓已解鎖": "Fujian Prov: ✓ Unlocked",
      "福建省: 未解鎖": "Fujian Prov: Locked",
      "總進度": "Progress",
      "本局得分": "Score",
      "挑戰進度明細": "Progress Breakdown",
      "📍 地標完成度（自動去重統計）": "📍 Landmarks Progress (Deduplicated)",
      "📊 軌道系統總百分比 (點擊放大該系統範圍)": "📊 Rail Systems Progress (Click to Zoom)",
      "✅ 制霸": "✅ Clear",
      "📍縮放": "📍Zoom",
      "📍定位": "📍Locate",
      "尚無動態": "No activity yet",
      "對手": "Opponent",
      "輸入地名按 Enter 作答...": "Type a place name and press Enter...",
      "🔒 僅房主可調整行政區範圍！": "🔒 Only the host can change the map scope!",
      "🔒 僅房主可變更設定！": "🔒 Only the host can change settings!",
      "全台灣": "All Taiwan",
      "全臺": "All TW",
      "北部": "North",
      "中部": "Central",
      "南部": "South",
      "東部": "East",
      "離島": "Islands",
      "山區鄉鎮": "Mountain",
      "山區": "Mountain",
      "西部平原": "West Plain",
      "東部平原": "East Plain",
      "西部濱海": "West Coast",
      "東部濱海": "East Coast",
      "全國": "Nationwide",
      "全境": "All",
      "全部": "All",
      "縣市": "County/City",
      "鄉鎮市區": "Township/District",
      "都道府縣": "Prefecture",
      "市區町村": "Municipality",
      "省級行政區": "Province/Region",
      "省市": "Province/City",
      "地級市區": "Prefecture/District",
      "國家": "Country",
      "大區": "Region",
      "分區": "Region",
      "行政區": "Division",
      "首都／省會": "Capital",
      "首都": "Capital",
      "省會": "Provincial Capital",
      "縣廳": "Prefectural Capital",
      "機場": "Airports",
      "港口": "Ports",
      "水庫": "Reservoirs",
      "湖泊": "Lakes",
      "傳統聚落": "Settlements",
      "地標景點": "Landmarks",
      "車站路線": "Rail Stations",
      "各縣市完成度明細": "Progress by County/City",
      "各都道府縣完成度明細": "Progress by Prefecture",
      "各省市完成度明細": "Progress by Province",
      "各大區完成度明細": "Progress by Region",
      "各地方完成度明細": "Progress by Region",
      "各分區完成度明細": "Progress by Region",
      "各地理大區完成度明細": "Progress by Region"
    },
    "ja": {
      "繁體中文（台灣）": "繁體中文（台灣）",
      "繁體中文（香港）": "繁體中文（香港）",
      "简体中文": "简体中文",
      "日本語": "日本語",
      "English (US)": "English (US)",
      "🌐 介面語言與預設語系": "🌐 表示言語とデフォルト言語",
      "目前顯示語言": "現在の表示言語",
      "啟動時預設語言": "起動時のデフォルト言語",
      "自動偵測（依瀏覽器語言）": "自動検出（ブラウザの言語）",
      "切換語言會即時套用到所有介面、設定與預設官方地名翻譯": "切り替えるとUI・設定・公式地名表示が即座に反映されます",
      "🇹🇼 台灣": "🇹🇼 台湾",
      "🇯🇵 日本": "🇯🇵 日本",
      "🇨🇳 中國": "🇨🇳 中国",
      "🇹🇼 中華民國1945": "🇹🇼 中華民国1945",
      "🌍 世界": "🌍 世界",
      "🇹🇼🇯🇵🇨🇳 台日中": "🇹🇼🇯🇵🇨🇳 台日中",
      "🇹🇼🇯🇵🇹🇼 台日民國": "🇹🇼🇯🇵🇹🇼 台日民国",
      "國": "国",
      "省／六都": "省・直轄市",
      "22縣市": "22県市",
      "368鄉鎮": "368郷鎮市区",
      "47都道府縣": "47都道府県",
      "1739市區町村": "1,739市区町村",
      "33省級": "33省級",
      "475地級市區": "475地級市・区",
      "50省市": "50省市",
      "196國": "196カ国",
      "休閒": "カジュアル",
      "僅縣市": "県市のみ",
      "後綴": "接尾語厳格",
      "全名": "フルネーム",
      "階層": "階層アンロック",
      "自由作答": "自由解答",
      "隨機指圖": "ランダム出題",
      "點選指圖": "クリック出題",
      "衛星辨識": "衛星画像クイズ",
      "🔒 鎖定目標視野": "🔒 視野を固定",
      "⌨️ 不自動匹配（需按 Enter）": "⌨️ 自動判定オフ（Enter送信）",
      "🔢 單題輸入上限": "🔢 1問の入力上限",
      "⚠️ 允許輸入錯誤扣分": "⚠️ 誤答減点を許可",
      "分/次": "点/回",
      "給名標點": "ピンドロップ",
      "背題模式": "学習モード",
      "背題": "学習",
      "正計時": "ストップウォッチ",
      "倒數計時": "カウントダウン",
      "路網疊圖: 關": "路線図: オフ",
      "路網疊圖: 純軌": "路線図: 路線のみ",
      "路網疊圖: 全開": "路線図: 全表示",
      "路網: 關": "路線: オフ",
      "路網: 純軌": "路線: 軌道のみ",
      "路網: 全開": "路線: 全表示",
      "標註: 智慧內嵌+拉線": "ラベル: 自動内包+引出線",
      "標註: 強制外圍拉線": "ラベル: 全て引出線",
      "標註: 僅內嵌文字": "ラベル: 内包のみ",
      "🗺️ 區界: 開": "🗺️ 境界線: オン",
      "🗺️ 區界: 關": "🗺️ 境界線: オフ",
      "📖 退出背題": "📖 学習終了",
      "🔄 縮回全圖": "🔄 全体表示",
      "🔄 全圖": "🔄 全体表示",
      "🚀 確認套用設定": "🚀 設定を適用",
      "標出：": "位置指定：",
      "直接開始": "すぐ開始",
      "👑 複製開房連結": "👑 ルーム作成URLをコピー",
      "🔗 複製開房設定": "🔗 ルーム設定をコピー",
      "🪜 行政層級": "🪜 行政階層",
      "⚡ 最細行政區＋最難": "⚡ 最細区分＋最高難度",
      "選取層級會自動預選上層（未開世界地圖免猜國）· 一般模式直接作答，切「🔥 階層」須逐層解開": "下位階層を選ぶと上位階層が自動予約されます（世界地図なしでは国不要）。通常は直接解答、「🔥 階層」では上位から順に解放。",
      "先解鎖上層行政區（省／都道府縣／國）➔ 再逐層解鎖下層行政區！": "まず上位の行政区（省・都道府県・国）を解放 ➔ 次に下位の行政区を解答！",
      "尚未解鎖任何上層行政區（先輸入省／都道府縣或國家解鎖）": "上位行政区が未解放です（先に省・都道府県・国を入力してください）",
      "📖 背題模式 · 所選範圍答案總覽": "📖 学習モード · 選択範囲の解答一覧",
      "🗺️ 國家進度": "🗺️ 国別進捗",
      "縣市級直轄市進度": "県市・直轄市進捗",
      "🎯 剩餘待猜": "🎯 残り問題数",
      "🗺️ 地區 (行政區)": "🗺️ 地域（行政区）",
      "🗺️ 國家": "🗺️ 国",
      "📍 點選大洲定位：": "📍 大陸へ移動：",
      "各大洲完成度明細": "大陸別の進捗内訳",
      "📍點擊放大": "📍拡大",
      "(點擊放大定位)": "（クリックで拡大）",
      "(直轄市)": "（直轄市）",
      "直轄市": "直轄市",
      "✓ 已解鎖 · 100%": "✓ 解放済 · 100%",
      "載入圖資中": "地図データ読込中",
      "圖資已就緒": "地図準備完了",
      "無固定前綴 (自由打)": "接頭語なし（自由入力）",
      "已解鎖前綴：": "解放済み接頭語：",
      "點選套用前綴：": "クリックで接頭語適用：",
      "臺灣省: ✓已解鎖": "台湾省: ✓解放済",
      "臺灣省: 未解鎖": "台湾省: 未解放",
      "福建省: ✓已解鎖": "福建省: ✓解放済",
      "福建省: 未解鎖": "福建省: 未解放",
      "總進度": "総合進捗",
      "本局得分": "スコア",
      "挑戰進度明細": "進捗内訳",
      "📍 地標完成度（自動去重統計）": "📍 ランドマーク達成率（重複除外）",
      "📊 軌道系統總百分比 (點擊放大該系統範圍)": "📊 鉄道路線別達成率（クリックで拡大）",
      "✅ 制霸": "✅ 制覇",
      "📍縮放": "📍拡大",
      "📍定位": "📍移動",
      "尚無動態": "履歴なし",
      "對手": "対戦相手",
      "輸入地名按 Enter 作答...": "地名を入力して Enter で解答...",
      "🔒 僅房主可調整行政區範圍！": "🔒 ホストのみ出題範囲を変更できます！",
      "🔒 僅房主可變更設定！": "🔒 ホストのみ設定を変更できます！",
      "全台灣": "台湾全域",
      "全臺": "全台湾",
      "北部": "北部",
      "中部": "中部",
      "南部": "南部",
      "東部": "東部",
      "離島": "離島",
      "山區鄉鎮": "山間部",
      "山區": "山間部",
      "西部平原": "西部平野",
      "東部平原": "東部平野",
      "西部濱海": "西部沿岸",
      "東部濱海": "東部沿岸",
      "縣市": "県市",
      "鄉鎮市區": "郷鎮市区",
      "都道府縣": "都道府県",
      "市區町村": "市区町村",
      "省級行政區": "省級行政区",
      "省市": "省・直轄市",
      "地級市區": "地級市・市轄区",
      "國家": "国",
      "大區": "地域",
      "分區": "エリア",
      "行政區": "行政区",
      "首都／省會": "首都・省都",
      "首都": "首都",
      "省會": "省都",
      "縣廳": "県庁所在地",
      "機場": "空港",
      "港口": "港湾",
      "水庫": "ダム",
      "湖泊": "湖沼",
      "傳統聚落": "伝統集落",
      "地標景點": "ランドマーク",
      "車站路線": "駅・路線",
      "各縣市完成度明細": "県市別の進捗内訳",
      "各都道府縣完成度明細": "都道府県別の進捗内訳",
      "各省市完成度明細": "省別の進捗内訳",
      "各大區完成度明細": "地域別の進捗内訳",
      "各地方完成度明細": "地方別の進捗内訳",
      "各分區完成度明細": "エリア別の進捗内訳"
    },
    "zh-HK": {
      "🌐 介面語言與預設語系": "🌐 介面語言與預設語言",
      "目前顯示語言": "目前顯示語言",
      "啟動時預設語言": "啟動時預設語言",
      "自動偵測（依瀏覽器語言）": "自動偵測（依瀏覽器語言）",
      "切換語言會即時套用到所有介面、設定與預設官方地名翻譯": "切換語言會即時套用到所有介面、設定與預設官方地名翻譯",
      "1739市區町村": "1739市區町村",
      "475地級市區": "475地級市區"
    },
    "zh-CN": {
      "🌐 介面語言與預設語系": "🌐 界面语言与默认语言",
      "目前顯示語言": "当前显示语言",
      "啟動時預設語言": "启动时默认语言",
      "自動偵測（依瀏覽器語言）": "自动检测（按浏览器语言）",
      "切換語言會即時套用到所有介面、設定與預設官方地名翻譯": "切换语言会实时应用到所有界面、设置和默认官方地名翻译",
      "1739市區町村": "1739市区町村",
      "475地級市區": "475地级市区",
      "33省級": "33省级",
      "47都道府縣": "47都道府县",
      "22縣市": "22县市",
      "368鄉鎮": "368乡镇",
      "省／六都": "省/六都",
      "50省市": "50省市",
      "196國": "196国",
      "國": "国"
    }
  };

  function _matchDynamicPatterns(s, loc) {
    let m;
    if (loc === "en-US") {
      if ((m = s.match(/^(\d+)\s*\/\s*(\d+)\s*題$/))) return `${m[1]} / ${m[2]}`;
      if ((m = s.match(/^(\d+)\s*\/\s*(\d+)\s*(區|站|座|處|國|縣市|項|省市|都道府縣)$/))) return `${m[1]} / ${m[2]}`;
      if ((m = s.match(/^(\d+)\s*(國|區|項|站|座|處)$/))) return `${m[1]}`;
      if ((m = s.match(/^(\d+)\s*.*?邊界就緒$/))) return `${m[1]} Boundaries Ready`;
      if ((m = s.match(/^全部\s*(\d+)\s*國$/))) return `All ${m[1]} Countries`;
      if ((m = s.match(/^背題範圍\s*·\s*共\s*(\d+)\s*項$/))) return `Study Scope · ${m[1]} items`;
      if ((m = s.match(/^📖\s*背題模式：已顯示所選範圍所有答案（共\s*(\d+)\s*項，正常顏色）$/))) return `📖 Study Mode: Showing all ${m[1]} answers in scope`;
      if ((m = s.match(/^題庫：(.+)$/))) return `Quiz: ${translateUiString(m[1], loc)}`;
      if ((m = s.match(/^(直轄市|臺灣省|福建省)\s*·\s*(\d+(?:\/\d+)?)\s*區$/))) return `${translateUiString(m[1], loc)} · ${m[2]}`;
      if ((m = s.match(/^找不到或不符合難度規則：「(.+)」$/))) return `Not found or doesn't match rule: "${m[1]}"`;
      if ((m = s.match(/^找不到或已解鎖：「(.+)」$/))) return `Not found or already unlocked: "${m[1]}"`;
      if ((m = s.match(/^房間\s*\((\d+)人\)$/))) return `Room (${m[1]})`;
      if ((m = s.match(/^全台\s*(\d+)\s*(區|縣市)$/))) return `Taiwan (${m[1]})`;
      if ((m = s.match(/^全日本\s*(\d+)\s*都道府縣$/))) return `Japan (${m[1]} Prefs)`;
      if ((m = s.match(/^日本\s*(\d+)\s*市區町村$/))) return `Japan (${m[1]} Munis)`;
      if ((m = s.match(/^全部\s*(\d+)\s*省級區$/))) return `China (${m[1]} Provs)`;
      if ((m = s.match(/^中國\s*(\d+)\s*地級市區$/))) return `China (${m[1]} Cities)`;
      if ((m = s.match(/^世界\s*(\d+)\s*國$/))) return `World (${m[1]} Countries)`;
      if ((m = s.match(/^📍\s*範圍：(.+)$/))) return `📍 Scope: ${translateUiString(m[1], loc)}`;
      if ((m = s.match(/^📍\s*請在地圖上標出：(.+?)（重名指定）$/))) return `📍 Pin on map: ${m[1]} (Disambiguated)`;
      if ((m = s.match(/^📍\s*請在地圖上標出：(.+)$/))) return `📍 Pin on map: ${m[1]}`;
      if ((m = s.match(/^👑\s*上級突破！已解鎖「(.+)」$/))) return `👑 Tier unlocked: "${m[1]}"`;
      if ((m = s.match(/^一次解鎖\s*(\d+)\s*項：(.+)$/))) return `Unlocked ${m[1]} items: ${m[2]}`;
      if ((m = s.match(/^解鎖：(.+)$/))) return `Unlocked: ${m[1]}`;
      if ((m = s.match(/^🎯\s*答對「(.+)」(.*)$/))) return `🎯 Correct: "${m[1]}"${m[2]}`;
      if ((m = s.match(/^🎉\s*解鎖.+?：(.+?)（可點右側標籤直接放大定位）$/))) return `🎉 Unlocked: ${m[1]}`;
      if ((m = s.match(/^找不到未解鎖的.+?「(.+)」$/))) return `Not found or already unlocked: "${m[1]}"`;
      if ((m = s.match(/^(\d+)\s*區$/))) return `${m[1]}`;
      if ((m = s.match(/^(\d+)\s*\/\s*(\d+)\s*(區|站|座|處|國|縣市)$/))) return `${m[1]}/${m[2]}`;
      if ((m = s.match(/^(\d+)\s*個$/))) return `${m[1]}`;
      if ((m = s.match(/^調整\s*▾$/))) return "Edit ▾";
      if ((m = s.match(/^收合\s*▴$/))) return "Hide ▴";
    } else if (loc === "ja") {
      if ((m = s.match(/^(\d+)\s*\/\s*(\d+)\s*題$/))) return `${m[1]} / ${m[2]} 問`;
      if ((m = s.match(/^(\d+)\s*\/\s*(\d+)\s*國$/))) return `${m[1]} / ${m[2]} カ国`;
      if ((m = s.match(/^(\d+)\s*\/\s*(\d+)\s*項$/))) return `${m[1]} / ${m[2]} 件`;
      if ((m = s.match(/^(\d+)\s*國$/))) return `${m[1]} カ国`;
      if ((m = s.match(/^(\d+)\s*.*?邊界就緒$/))) return `${m[1]} 境界データ準備完了`;
      if ((m = s.match(/^全部\s*(\d+)\s*國$/))) return `全 ${m[1]} カ国`;
      if ((m = s.match(/^背題範圍\s*·\s*共\s*(\d+)\s*項$/))) return `学習範囲 · 計 ${m[1]} 件`;
      if ((m = s.match(/^📖\s*背題模式：已顯示所選範圍所有答案（共\s*(\d+)\s*項，正常顏色）$/))) return `📖 学習モード：選択範囲の全 ${m[1]} 件の解答を表示中`;
      if ((m = s.match(/^找不到或不符合難度規則：「(.+)」$/))) return `該当なし、または難易度条件に不一致：「${m[1]}」`;
      if ((m = s.match(/^找不到或已解鎖：「(.+)」$/))) return `見つからないか解放済み：「${m[1]}」`;
      if ((m = s.match(/^房間\s*\((\d+)人\)$/))) return `ルーム (${m[1]}人)`;
      if ((m = s.match(/^全台\s*(\d+)\s*區$/))) return `台湾 全${m[1]}地域`;
      if ((m = s.match(/^全台\s*(\d+)\s*縣市$/))) return `台湾 全${m[1]}県市`;
      if ((m = s.match(/^全日本\s*(\d+)\s*都道府縣$/))) return `日本 全${m[1]}都道府県`;
      if ((m = s.match(/^日本\s*(\d+)\s*市區町村$/))) return `日本 全${m[1]}市区町村`;
      if ((m = s.match(/^全部\s*(\d+)\s*省級區$/))) return `中国 全${m[1]}省級`;
      if ((m = s.match(/^中國\s*(\d+)\s*地級市區$/))) return `中国 全${m[1]}地級市・区`;
      if ((m = s.match(/^世界\s*(\d+)\s*國$/))) return `世界 ${m[1]}カ国`;
      if ((m = s.match(/^📍\s*範圍：(.+)$/))) return `📍 範囲：${translateUiString(m[1], loc)}`;
      if ((m = s.match(/^📍\s*請在地圖上標出：(.+?)（重名指定）$/))) return `📍 地図上で位置を指定：${m[1]}（同名区別）`;
      if ((m = s.match(/^📍\s*請在地圖上標出：(.+)$/))) return `📍 地図上で位置を指定：${m[1]}`;
      if ((m = s.match(/^👑\s*上級突破！已解鎖「(.+)」$/))) return `👑 上位解放！「${m[1]}」`;
      if ((m = s.match(/^一次解鎖\s*(\d+)\s*項：(.+)$/))) return `${m[1]}件まとめて解放：${m[2]}`;
      if ((m = s.match(/^解鎖：(.+)$/))) return `解放：${m[1]}`;
      if ((m = s.match(/^🎯\s*答對「(.+)」(.*)$/))) return `🎯 正解「${m[1]}」${m[2]}`;
      if ((m = s.match(/^找不到未解鎖的.+?「(.+)」$/))) return `未解放の「${m[1]}」は見つかりません`;
      if ((m = s.match(/^(\d+)\s*區$/))) return `${m[1]}区`;
      if ((m = s.match(/^(\d+)\s*個$/))) return `${m[1]}個`;
      if ((m = s.match(/^調整\s*▾$/))) return "調整 ▾";
      if ((m = s.match(/^收合\s*▴$/))) return "閉じる ▴";
    }
    return null;
  }

  function translateUiString(rawStr, locale) {
    if (rawStr == null) return "";
    const orig = String(rawStr);
    const loc = normalizeUiLocaleCode(locale) || getUiLocale();
    if (loc === "zh-TW") return orig;

    const trimmed = orig.trim();
    if (!trimmed) return orig;

    const leadingWs = orig.slice(0, orig.indexOf(trimmed));
    const trailingWs = orig.slice(orig.indexOf(trimmed) + trimmed.length);

    const staticDict = global.GEOMASTER_UI_I18N && global.GEOMASTER_UI_I18N[loc];
    const extraDict = EXTRA_UI_DICT[loc];

    // Exact match in extra or static dictionary
    if (extraDict && Object.prototype.hasOwnProperty.call(extraDict, trimmed)) {
      return leadingWs + extraDict[trimmed] + trailingWs;
    }
    if (staticDict && Object.prototype.hasOwnProperty.call(staticDict, trimmed)) {
      return leadingWs + staticDict[trimmed] + trailingWs;
    }

    // Try whitespace-collapsed key (HTML indentation collapses to single spaces)
    const collapsed = trimmed.replace(/\s+/g, " ");
    if (collapsed !== trimmed) {
      if (extraDict && Object.prototype.hasOwnProperty.call(extraDict, collapsed)) {
        return leadingWs + extraDict[collapsed] + trailingWs;
      }
      if (staticDict && Object.prototype.hasOwnProperty.call(staticDict, collapsed)) {
        return leadingWs + staticDict[collapsed] + trailingWs;
      }
    }

    // Dynamic pattern match
    const dyn = _matchDynamicPatterns(collapsed, loc);
    if (dyn !== null) return leadingWs + dyn + trailingWs;

    // Fallback for zh-CN & zh-HK: authentic regional phrase + script conversion
    if (loc === "zh-CN") {
      return leadingWs + convertTradToSimp(_applyPhraseReplacements(trimmed, CN_UI_PHRASE_REPLACEMENTS)) + trailingWs;
    }
    if (loc === "zh-HK") {
      return leadingWs + _applyPhraseReplacements(trimmed, HK_UI_PHRASE_REPLACEMENTS) + trailingWs;
    }

    return orig;
  }

  // =========================================================================
  // DECLARATIVE & AUTOMATIC DOM TRANSLATOR (Zero .innerHTML, 100% lossless!)
  // =========================================================================
  const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "SVG", "PATH", "CODE", "PRE"]);
  const SKIP_IDS = new Set([
    "labels-overlay-dom",
    "ui-lang-select",
    "perf-ui-lang-select",
    "scope-ui-lang-select",
    "leaflet-map"
  ]);
  const TRANS_ATTRS = ["data-tip", "placeholder", "title", "aria-label"];

  function _shouldSkipElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (el.id && SKIP_IDS.has(el.id)) return true;
    if (el.getAttribute && el.getAttribute("data-no-i18n") === "true") return true;
    return false;
  }

  function _applyNodeI18n(node, loc) {
    if (!node) return;
    if (node.nodeType === 3) {
      const cur = node.nodeValue || "";
      if (node.__i18nOrigText === undefined) {
        if (!/[\u4e00-\u9fff]/.test(cur)) return;
        node.__i18nOrigText = cur;
      }
      const next = translateUiString(node.__i18nOrigText, loc);
      if (node.nodeValue !== next) node.nodeValue = next;
      return;
    }
    if (node.nodeType === 1) {
      if (_shouldSkipElement(node)) return;
      for (let i = 0; i < TRANS_ATTRS.length; i++) {
        const attr = TRANS_ATTRS[i];
        const origKey = "__i18nOrig_" + attr;
        if (node[origKey] === undefined) {
          const val = node.getAttribute ? node.getAttribute(attr) : null;
          if (val && /[\u4e00-\u9fff]/.test(val)) {
            node[origKey] = val;
          }
        }
        if (node[origKey] !== undefined && node.setAttribute) {
          const translated = translateUiString(node[origKey], loc);
          if (node.getAttribute(attr) !== translated) {
            node.setAttribute(attr, translated);
          }
        }
      }
      // Also descend into <template> DocumentFragments so cloned templates are already localized!
      if (node.tagName === "TEMPLATE" && node.content && node.content.childNodes) {
        for (let i = 0; i < node.content.childNodes.length; i++) {
          _applyNodeI18n(node.content.childNodes[i], loc);
        }
        return;
      }
    }
    const children = node.childNodes;
    if (children && children.length) {
      for (let i = 0; i < children.length; i++) {
        _applyNodeI18n(children[i], loc);
      }
    }
  }

  function applyDomI18n(root, locale) {
    const loc = normalizeUiLocaleCode(locale) || getUiLocale();
    if (typeof document === "undefined") return;
    const target = root || document.body;
    if (target) _applyNodeI18n(target, loc);
    if (document.documentElement) {
      const meta = getUiLocaleMeta(loc);
      document.documentElement.lang = meta.htmlLang;
    }
  }

  function syncLanguageSelectorsUI(locale) {
    const loc = normalizeUiLocaleCode(locale) || getUiLocale();
    const defPref = getDefaultUiLocalePref();
    if (typeof document === "undefined") return;
    ["ui-lang-select", "perf-ui-lang-select", "scope-ui-lang-select"].forEach((id) => {
      const sel = document.getElementById(id);
      if (sel && sel.value !== loc) sel.value = loc;
    });
    const defSel = document.getElementById("perf-default-lang-select");
    if (defSel && defSel.value !== defPref) defSel.value = defPref;
  }

  function setUiLocale(locale, opts = {}) {
    const norm = normalizeUiLocaleCode(locale) || "zh-TW";
    _activeUiLocale = norm;
    if (typeof state !== "undefined" && state) {
      state.uiLocale = norm;
    }
    if (opts.persist !== false) {
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem(UI_LOCALE_STORAGE_KEY, norm);
        }
      } catch (_) {}
    }
    if (opts.setAsDefault) {
      setDefaultUiLocalePref(norm);
    }

    syncLanguageSelectorsUI(norm);
    if (typeof document !== "undefined") {
      const tipPop = document.getElementById("floating-tip-popover");
      if (tipPop) tipPop.classList.add("hidden");
    }
    applyDomI18n(typeof document !== "undefined" ? document.body : null, norm);

    if (opts.skipRefresh) return norm;

    // Refresh all live rendered surfaces cleanly
    const safeCall = (fn) => {
      try { if (typeof fn === "function") fn(); } catch (_) {}
    };
    safeCall(typeof renderMapPackSwitcherUI !== "undefined" ? renderMapPackSwitcherUI : null);
    safeCall(typeof renderMapPackLevelsBarUI !== "undefined" ? renderMapPackLevelsBarUI : null);
    safeCall(typeof applyActivePackFeatureGatingUI !== "undefined" ? applyActivePackFeatureGatingUI : null);
    safeCall(typeof updatePrefixDropdownUI !== "undefined" ? updatePrefixDropdownUI : null);
    safeCall(typeof updateSuffixControlsUI !== "undefined" ? updateSuffixControlsUI : null);
    safeCall(typeof renderScopeModalGrid !== "undefined" ? renderScopeModalGrid : null);
    safeCall(typeof syncConfigButtonsUI !== "undefined" ? syncConfigButtonsUI : null);
    safeCall(typeof updateModeBadgeText !== "undefined" ? updateModeBadgeText : null);
    safeCall(typeof updateScoreAndProgressUI !== "undefined" ? updateScoreAndProgressUI : null);
    safeCall(typeof updateTargetBannerUI !== "undefined" ? updateTargetBannerUI : null);
    safeCall(typeof updatePinDropBannerAndDockUI !== "undefined" ? updatePinDropBannerAndDockUI : null);
    safeCall(typeof renderSmartLabelsAndLeaderLines !== "undefined" ? renderSmartLabelsAndLeaderLines : null);
    safeCall(typeof refreshPoiMapLayer !== "undefined" ? refreshPoiMapLayer : null);
    safeCall(typeof updateRoadAndRailwayTileOverlays !== "undefined" ? updateRoadAndRailwayTileOverlays : null);
    safeCall(typeof renderRoomConciseSettingsSummary !== "undefined" ? renderRoomConciseSettingsSummary : null);
    safeCall(typeof updateP2PLobbyUI !== "undefined" ? updateP2PLobbyUI : null);
    // Re-pass DOM i18n once after dynamic re-renders to catch newly created elements
    applyDomI18n(typeof document !== "undefined" ? document.body : null, norm);
    return norm;
  }

  // Export cleanly onto global window (file:// & Node VM compatible)
  const api = {
    SUPPORTED_UI_LOCALES,
    UI_LOCALE_META,
    UI_LOCALE_STORAGE_KEY,
    DEFAULT_UI_LOCALE_STORAGE_KEY,
    normalizeUiLocaleCode,
    detectBrowserUiLocale,
    detectInitialUiLocale,
    getDefaultUiLocalePref,
    setDefaultUiLocalePref,
    getUiLocale,
    getUiLocaleMeta,
    setUiLocale,
    syncLanguageSelectorsUI,
    applyDomI18n,
    translateUiString,
    convertTradToSimp,
    convertSimpToTrad,
    convertTradToJa,
    normalizeMultilingualInput,
    getLocalizedItemName,
    getLocalizedItemShortName,
    getLocalizedGroupName,
    getLocalizedFullItemName,
    getLocalizedPoiName,
    getLocalizedStationName,
    getLocalizedAcceptedItemNames
  };

  global.GeoI18n = api;
  Object.keys(api).forEach((k) => {
    global[k] = api[k];
  });
  global.tUi = translateUiString;
})(typeof window !== "undefined" ? window : globalThis);
