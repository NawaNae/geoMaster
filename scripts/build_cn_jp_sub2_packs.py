#!/usr/bin/env python3
"""
Build lazy-loaded second-level administrative division packs for:
  1. China (cn_prov -> sub2): 475 prefecture-level cities, autonomous prefectures,
     leagues, provincially-administered county-level units, municipality districts,
     Hong Kong 18 districts, and Macau 8 parishes.
     Source: Aliyun DataV GeoAtlas (100000_full_city.json), excluding Taiwan (710000).
  2. Japan (jp_pref -> sub2): 1,747 official municipalities (cities, special wards,
     towns, villages) from MLIT N03 (smartnews-smri/japan-topography s0001) enriched
     with official Japanese Kanji, Hiragana, and GSI English names from
     OtterSou/japan-municipalities (0-all.tsv).

Outputs (file:// compatible, vanilla JS):
  - data/packs/cn-sub2-pack.js
  - data/packs/jp-sub2-pack.js
"""

import json
import math
import re
import subprocess
import unicodedata
import urllib.request
from collections import defaultdict
from pathlib import Path

import shapely
from shapely.geometry import MultiPolygon, Polygon, shape
from shapely.validation import make_valid

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "data" / "packs"

HEADERS = {"User-Agent": "GeoMasterTW-Builder/1.0"}


def fetch_text(url: str, timeout: int = 30) -> str:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8-sig")


def load_opencc_dict(url: str) -> dict[str, str]:
    text = fetch_text(url)
    mapping = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split("\t")
        if len(parts) >= 2:
            key = parts[0]
            val = parts[1].split(" ")[0]
            mapping[key] = val
    return mapping


def load_pinyin_dict() -> dict[str, str]:
    text = fetch_text("https://raw.githubusercontent.com/mozillazg/pinyin-data/master/pinyin.txt")
    mapping = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        m = re.match(r"U\+([0-9A-F]+):\s*([^#\s]+)", line)
        if m:
            cp = int(m.group(1), 16)
            first = m.group(2).split(",")[0].strip()
            # strip tone marks
            plain = "".join(
                ch for ch in unicodedata.normalize("NFD", first)
                if unicodedata.category(ch) != "Mn"
            )
            plain = plain.replace("ü", "u").replace("v", "u")
            mapping[chr(cp)] = plain
    return mapping


# =========================================================================
# CHINA PROVINCE METADATA (Aligned 1:1 with data/packs/cn-prov-pack.js)
# =========================================================================
CN_PROV_BY_PREFIX = {
    "11": ("cn_beijing", "北京市", "華北"),
    "12": ("cn_tianjin", "天津市", "華北"),
    "13": ("cn_hebei", "河北省", "華北"),
    "14": ("cn_shanxi", "山西省", "華北"),
    "15": ("cn_neimenggu", "內蒙古自治區", "華北"),
    "21": ("cn_liaoning", "遼寧省", "東北"),
    "22": ("cn_jilin", "吉林省", "東北"),
    "23": ("cn_heilongjiang", "黑龍江省", "東北"),
    "31": ("cn_shanghai", "上海市", "華東"),
    "32": ("cn_jiangsu", "江蘇省", "華東"),
    "33": ("cn_zhejiang", "浙江省", "華東"),
    "34": ("cn_anhui", "安徽省", "華東"),
    "35": ("cn_fujian", "福建省", "華東"),
    "36": ("cn_jiangxi", "江西省", "華東"),
    "37": ("cn_shandong", "山東省", "華東"),
    "41": ("cn_henan", "河南省", "華中"),
    "42": ("cn_hubei", "湖北省", "華中"),
    "43": ("cn_hunan", "湖南省", "華中"),
    "44": ("cn_guangdong", "廣東省", "華南"),
    "45": ("cn_guangxi", "廣西壯族自治區", "華南"),
    "46": ("cn_hainan", "海南省", "華南"),
    "50": ("cn_chongqing", "重慶市", "西南"),
    "51": ("cn_sichuan", "四川省", "西南"),
    "52": ("cn_guizhou", "貴州省", "西南"),
    "53": ("cn_yunnan", "雲南省", "西南"),
    "54": ("cn_xizang", "西藏自治區", "西南"),
    "61": ("cn_shaanxi", "陝西省", "西北"),
    "62": ("cn_gansu", "甘肅省", "西北"),
    "63": ("cn_qinghai", "青海省", "西北"),
    "64": ("cn_ningxia", "寧夏回族自治區", "西北"),
    "65": ("cn_xinjiang", "新疆維吾爾自治區", "西北"),
    "81": ("cn_hongkong", "香港特別行政區", "華南"),
    "82": ("cn_macau", "澳門特別行政區", "華南"),
}

# Official English names for HK 18 districts, Macau 8 parishes, and special CN cities
CN_SPECIAL_EN = {
    # Hong Kong 18 Districts
    "810001": ("Central and Western District", ["Central and Western"]),
    "810002": ("Wan Chai District", ["Wan Chai", "Wanchai"]),
    "810003": ("Eastern District", ["Eastern"]),
    "810004": ("Southern District", ["Southern"]),
    "810005": ("Yau Tsim Mong District", ["Yau Tsim Mong"]),
    "810006": ("Sham Shui Po District", ["Sham Shui Po"]),
    "810007": ("Kowloon City District", ["Kowloon City"]),
    "810008": ("Wong Tai Sin District", ["Wong Tai Sin"]),
    "810009": ("Kwun Tong District", ["Kwun Tong"]),
    "810010": ("Tsuen Wan District", ["Tsuen Wan"]),
    "810011": ("Tuen Mun District", ["Tuen Mun"]),
    "810012": ("Yuen Long District", ["Yuen Long"]),
    "810013": ("North District", ["North"]),
    "810014": ("Tai Po District", ["Tai Po"]),
    "810015": ("Sha Tin District", ["Sha Tin", "Shatin"]),
    "810016": ("Sai Kung District", ["Sai Kung"]),
    "810017": ("Kwai Tsing District", ["Kwai Tsing"]),
    "810018": ("Islands District", ["Islands"]),
    # Macau 8 Parishes / Zones
    "820001": ("Nossa Senhora de Fátima Parish", ["Our Lady of Fatima", "Fatima Parish"]),
    "820002": ("Santo António Parish", ["St. Anthony Parish"]),
    "820003": ("São Lázaro Parish", ["St. Lazarus Parish"]),
    "820004": ("São Lourenço Parish", ["St. Lawrence Parish"]),
    "820005": ("Sé Parish", ["Cathedral Parish", "Se"]),
    "820006": ("Nossa Senhora do Carmo Parish", ["Taipa", "Carmo Parish"]),
    "820007": ("Cotai", ["Cotai Reclamation Area"]),
    "820008": ("São Francisco Xavier Parish", ["Coloane", "St. Francis Xavier Parish"]),
    # Notable minority / conventional English spellings
    "150100": ("Hohhot City", ["Hohhot"]),
    "150200": ("Baotou City", ["Baotou"]),
    "150700": ("Hulunbuir City", ["Hulunbuir"]),
    "150800": ("Bayannur City", ["Bayannur"]),
    "150900": ("Ulanqab City", ["Ulanqab"]),
    "152200": ("Hinggan League", ["Hinggan", "Xing'an League"]),
    "152500": ("Xilingol League", ["Xilingol", "Xilin Gol"]),
    "152900": ("Alxa League", ["Alxa"]),
    "230100": ("Harbin City", ["Harbin"]),
    "230200": ("Qiqihar City", ["Qiqihar"]),
    "230800": ("Jiamusi City", ["Jiamusi"]),
    "231000": ("Mudanjiang City", ["Mudanjiang"]),
    "232700": ("Greater Khingan Prefecture", ["Daxing'anling", "Greater Khingan"]),
    "350200": ("Xiamen City", ["Xiamen", "Amoy"]),
    "440100": ("Guangzhou City", ["Guangzhou", "Canton"]),
    "440300": ("Shenzhen City", ["Shenzhen"]),
    "540100": ("Lhasa City", ["Lhasa"]),
    "540200": ("Shigatse City", ["Shigatse", "Xigaze"]),
    "540300": ("Chamdo City", ["Chamdo", "Qamdo"]),
    "540400": ("Nyingchi City", ["Nyingchi"]),
    "540500": ("Shannan City", ["Shannan", "Lhoka"]),
    "540600": ("Nagqu City", ["Nagqu"]),
    "542500": ("Ngari Prefecture", ["Ngari", "Ali"]),
    "610100": ("Xi'an City", ["Xi'an", "Xian"]),
    "650100": ("Ürümqi City", ["Urumqi", "Ürümqi"]),
    "650200": ("Karamay City", ["Karamay"]),
    "650400": ("Turpan City", ["Turpan"]),
    "650500": ("Hami City", ["Hami", "Kumul"]),
    "652300": ("Changji Hui Autonomous Prefecture", ["Changji"]),
    "652700": ("Bortala Mongol Autonomous Prefecture", ["Bortala"]),
    "652800": ("Bayingolin Mongol Autonomous Prefecture", ["Bayingolin"]),
    "652900": ("Aksu Prefecture", ["Aksu"]),
    "653000": ("Kizilsu Kirgiz Autonomous Prefecture", ["Kizilsu"]),
    "653100": ("Kashgar Prefecture", ["Kashgar", "Kashi"]),
    "653200": ("Hotan Prefecture", ["Hotan", "Khotan"]),
    "654000": ("Ili Kazakh Autonomous Prefecture", ["Ili"]),
    "654200": ("Tacheng Prefecture", ["Tacheng"]),
    "654300": ("Altay Prefecture", ["Altay"]),
    "210100": ("Shenyang City", ["Shenyang"]),
    "210200": ("Dalian City", ["Dalian"]),
    "220100": ("Changchun City", ["Changchun"]),
    "320100": ("Nanjing City", ["Nanjing"]),
    "330100": ("Hangzhou City", ["Hangzhou"]),
    "420100": ("Wuhan City", ["Wuhan"]),
    "510100": ("Chengdu City", ["Chengdu"]),
    "530100": ("Kunming City", ["Kunming"]),
}

# Polyphone corrections for Chinese place names in Pinyin
PINYIN_CHAR_FIX = {
    "重": "chong",
    "长": "chang",
    "厦": "xia",
    "沈": "shen",
    "蚌": "beng",
    "六": "lu",   # overridden below only for 六安
    "单": "shan",
    "亳": "bo",
    "宿": "su",
    "漯": "luo",
    "濮": "pu",
    "衢": "qu",
    "丽": "li",
    "台": "tai",
    "乐": "le",
    "雅": "ya",
    "阿": "a",
    "都": "du",
    "朝阳": "chaoyang",
    "齐齐哈尔": "qiqihar",
    "六安": "luan",
    "六盘水": "liupanshui",
    "重庆": "chongqing",
    "长春": "changchun",
    "长沙": "changsha",
    "长治": "changzhi",
    "长宁": "changning",
    "长安": "changan",
    "大兴": "daxing",
    "嘉兴": "jiaxing",
    "绍兴": "shaoxing",
    "兴安": "xingan",
    "宜兴": "yixing",
    "德阳": "deyang",
    "绵阳": "mianyang",
    "资阳": "ziyang",
    "南充": "nanchong",
    "广安": "guangan",
    "遂宁": "suining",
    "眉山": "meishan",
    "内江": "neijiang",
    "乐山": "leshan",
    "百色": "baise",
    "河池": "hechi",
    "崇左": "chongzuo",
    "防城港": "fangchenggang",
    "北海": "beihai",
    "钦州": "qinzhou",
    "玉林": "yulin",
    "贵港": "guigang",
    "梧州": "wuzhou",
    "贺州": "hezhou",
    "来宾": "laibin",
    "桂林": "guilin",
    "柳州": "liuzhou",
    "南宁": "nanning",
    "东莞": "dongguan",
    "佛山": "foshan",
    "中山": "zhongshan",
    "珠海": "zhuhai",
    "汕头": "shantou",
    "湛江": "zhanjiang",
    "茂名": "maoming",
    "肇庆": "zhaoqing",
    "惠州": "huizhou",
    "梅州": "meizhou",
    "汕尾": "shanwei",
    "河源": "heyuan",
    "阳江": "yangjiang",
    "清远": "qingyuan",
    "潮州": "chaozhou",
    "揭阳": "jieyang",
    "云浮": "yunfu",
    "韶关": "shaoguan",
    "江门": "jiangmen",
    "咸阳": "xianyang",
    "宝鸡": "baoji",
    "渭南": "weinan",
    "汉中": "hanzhong",
    "安康": "ankang",
    "商洛": "shangluo",
    "延安": "yanan",
    "榆林": "yulin",
    "铜川": "tongchuan",
    "银川": "yinchuan",
    "石嘴山": "shizuishan",
    "吴忠": "wuzhong",
    "固原": "guyuan",
    "中卫": "zhongwei",
    "西宁": "xining",
    "海东": "haidong",
    "兰州": "lanzhou",
    "天水": "tianshui",
    "酒泉": "jiuquan",
    "张掖": "zhangye",
    "武威": "wuwei",
    "定西": "dingxi",
    "陇南": "longnan",
    "平凉": "pingliang",
    "庆阳": "qingyang",
    "白银": "baiyin",
    "金昌": "jinchang",
    "嘉峪关": "jiayuguan",
    "合肥": "hefei",
    "芜湖": "wuhu",
    "蚌埠": "bengbu",
    "淮南": "huainan",
    "马鞍山": "maanshan",
    "淮北": "huaibei",
    "铜陵": "tongling",
    "安庆": "anqing",
    "黄山": "huangshan",
    "滁州": "chuzhou",
    "阜阳": "fuyang",
    "宿州": "suzhou",
    "亳州": "bozhou",
    "池州": "chizhou",
    "宣城": "xuancheng",
    "济宁": "jining",
    "济南": "jinan",
    "青岛": "qingdao",
    "淄博": "zibo",
    "枣庄": "zaozhuang",
    "东营": "dongying",
    "烟台": "yantai",
    "潍坊": "weifang",
    "泰安": "taian",
    "威海": "weihai",
    "日照": "rizhao",
    "临沂": "linyi",
    "德州": "dezhou",
    "聊城": "liaocheng",
    "滨州": "binzhou",
    "菏泽": "heze",
    "东城": "dongcheng",
    "西城": "xicheng",
    "海淀": "haidian",
    "丰台": "fengtai",
    "石景山": "shijingshan",
    "门头沟": "mentougou",
    "房山": "fangshan",
    "通州": "tongzhou",
    "顺义": "shunyi",
    "昌平": "changping",
    "密云": "miyun",
    "怀柔": "huairou",
    "平谷": "pinggu",
    "延庆": "yanqing",
    "浦东新": "pudong",
    "闵行": "minhang",
    "宝山": "baoshan",
    "嘉定": "jiading",
    "金山": "jinshan",
    "松江": "songjiang",
    "青浦": "qingpu",
    "奉贤": "fengxian",
    "崇明": "chongming",
    "黄浦": "huangpu",
    "徐汇": "xuhui",
    "静安": "jingan",
    "普陀": "putuo",
    "虹口": "hongkou",
    "杨浦": "yangpu",
    "渝中": "yuzhong",
    "万州": "wanzhou",
    "涪陵": "fuling",
    "大渡口": "dadukou",
    "江北": "jiangbei",
    "沙坪坝": "shapingba",
    "九龙坡": "jiulongpo",
    "南岸": "nanan",
    "北碚": "beibei",
    "綦江": "qijiang",
    "大足": "dazu",
    "渝北": "yubei",
    "巴南": "banan",
    "黔江": "qianjiang",
    "长寿": "changshou",
    "江津": "jiangjin",
    "合川": "hechuan",
    "永川": "yongchuan",
    "南川": "nanchuan",
    "璧山": "bishan",
    "铜梁": "tongliang",
    "潼南": "tongnan",
    "荣昌": "rongchang",
    "开州": "kaizhou",
    "梁平": "liangping",
    "武隆": "wulong",
    "城口": "chengkou",
    "丰都": "fengdu",
    "垫江": "dianjiang",
    "忠": "zhong",
    "云阳": "yunyang",
    "奉节": "fengjie",
    "巫山": "wushan",
    "巫溪": "wuxi",
    "石柱": "shizhu",
    "秀山": "xiushan",
    "酉阳": "youyang",
    "彭水": "pengshui",
}

# Ethnic suffix stripping for concise baseName in Chinese autonomous prefectures/counties
CN_ETHNIC_WORDS = [
    "布依族苗族", "土家族苗族", "苗族侗族", "哈尼族彝族", "壮族苗族",
    "傣族景颇族", "傈僳族", "藏族羌族", "蒙古族藏族", "回族",
    "藏族", "彝族", "白族", "傣族", "苗族", "土家族", "朝鲜族",
    "蒙古族", "哈萨克", "柯尔克孜", "维吾尔", "黎族苗族", "黎族",
    "壮族", "瑶族", "侗族", "布依族", "水家族", "羌族", "蒙古",
    "土家族", "满族", "朝鲜"
]

CN_S2T_PHRASE_FIX = {
    "松江": "松江",
    "松原": "松原",
    "台州": "台州",
    "丰台": "豐台",
    "烟台": "煙台",
    "邢台": "邢台",
    "东台": "東台",
    "五家渠": "五家渠",
    "钟祥": "鍾祥",
    "钟山": "鍾山",
    "咸宁": "咸寧",
    "咸阳": "咸陽",
    "曲靖": "曲靖",
    "松滋": "松滋",
    "宿迁": "宿遷",
    "宿州": "宿州",
    "范县": "范縣",
    "余姚": "餘姚",
    "余杭": "餘杭",
    "昆玉": "昆玉",
    "昆明": "昆明",
    "昆山": "崑山",
    "双鸭山": "雙鴨山",
    "乌鲁木齐": "烏魯木齊",
    "齐齐哈尔": "齊齊哈爾",
    "呼和浩特": "呼和浩特",
    "克孜勒苏": "克孜勒蘇",
    "博尔塔拉": "博爾塔拉",
    "巴音郭楞": "巴音郭楞",
    "阿克苏": "阿克蘇",
    "喀什": "喀什",
    "吐鲁番": "吐魯番",
    "日喀则": "日喀則",
    "那曲": "那曲",
    "拉萨": "拉薩",
    "昌都": "昌都",
    "林芝": "林芝",
    "山南": "山南",
    "阿里": "阿里",
    "丽江": "麗江",
    "丽水": "麗水",
    "厦门": "廈門",
    "沈阳": "瀋陽",
    "郑州": "鄭州",
    "重庆": "重慶",
    "温州": "溫州",
    "绵阳": "綿陽",
    "广元": "廣元",
    "广安": "廣安",
    "广州": "廣州",
    "东营": "東營",
    "东莞": "東莞",
    "沧州": "滄州",
    "潍坊": "濰坊",
    "济宁": "濟寧",
    "济南": "濟南",
    "济源": "濟源",
    "临沂": "臨沂",
    "临汾": "臨汾",
    "临沧": "臨滄",
    "临夏": "臨夏",
    "临高": "臨高",
    "连云港": "連雲港",
    "镇江": "鎮江",
    "无锡": "無錫",
    "苏州": "蘇州",
    "扬州": "揚州",
    "盐城": "鹽城",
    "淮安": "淮安",
    "徐州": "徐州",
    "常州": "常州",
    "南通": "南通",
    "泰州": "泰州",
    "绍兴": "紹興",
    "嘉兴": "嘉興",
    "湖州": "湖州",
    "宁波": "寧波",
    "金华": "金華",
    "衢州": "衢州",
    "舟山": "舟山",
    "合肥": "合肥",
    "芜湖": "蕪湖",
    "马鞍山": "馬鞍山",
    "铜陵": "銅陵",
    "安庆": "安慶",
    "黄山": "黃山",
    "滁州": "滁州",
    "阜阳": "阜陽",
    "六安": "六安",
    "亳州": "亳州",
    "宣城": "宣城",
    "蚌埠": "蚌埠",
    "淮南": "淮南",
    "淮北": "淮北",
    "池州": "池州",
    "漳州": "漳州",
    "龙岩": "龍岩",
    "宁德": "寧德",
    "莆田": "莆田",
    "三明": "三明",
    "南平": "南平",
    "泉州": "泉州",
    "福州": "福州",
    "湾仔": "灣仔",
    "观塘": "觀塘",
    "黄大仙": "黃大仙",
    "深水埗": "深水埗",
    "离岛": "離島",
    "荃湾": "荃灣",
    "屯门": "屯門",
    "元朗": "元朗",
    "葵青": "葵青",
    "花地玛堂区": "花地瑪堂區",
    "圣方济各堂区": "聖方濟各堂區",
    "嘉模堂区": "嘉模堂區",
    "路氹填海区": "路氹填海區",
    "风顺堂区": "風順堂區",
    "大堂区": "大堂區",
    "望德堂区": "望德堂區",
    "花王堂区": "花王堂區",
    "松": "松",
    "丰": "豐",
    "云": "雲",
    "万": "萬",
    "干": "干",
    "余": "余",
    "台": "台",
    "里": "里",
    "钟": "鐘",
    "后": "後",
    "面": "面",
    "谷": "谷",
    "准": "準",
    "蒙": "蒙",
    "郁": "鬱",
    "宁": "寧",
    "区": "區",
    "县": "縣",
    "州": "州",
    "市": "市",
}


def s2t_cn_place(text: str, s2t_char: dict[str, str], s2t_phrase: dict[str, str]) -> str:
    if not text:
        return ""
    if text in CN_S2T_PHRASE_FIX:
        return CN_S2T_PHRASE_FIX[text]
    # Check prefix phrase replacements first
    out = text
    for k, v in sorted(CN_S2T_PHRASE_FIX.items(), key=lambda kv: -len(kv[0])):
        if len(k) >= 2 and k in out:
            out = out.replace(k, v)
    # Apply OpenCC phrase dict for 2+ char keys that match
    res = []
    i = 0
    n = len(out)
    while i < n:
        matched = False
        for ln in (4, 3, 2):
            if i + ln <= n:
                seg = out[i : i + ln]
                if seg in s2t_phrase and seg not in ("松江", "松原", "台州", "丰台", "烟台", "邢台", "咸宁", "咸阳", "昆明"):
                    res.append(s2t_phrase[seg])
                    i += ln
                    matched = True
                    break
        if not matched:
            ch = out[i]
            if ch in CN_S2T_PHRASE_FIX:
                res.append(CN_S2T_PHRASE_FIX[ch])
            else:
                res.append(s2t_char.get(ch, ch))
            i += 1
    return "".join(res)


def t2ja_place(text: str, t2jp_char: dict[str, str]) -> str:
    # Convert Traditional Chinese characters to Japanese Shinjitai where applicable
    out = []
    for ch in text:
        out.append(t2jp_char.get(ch, ch))
    return "".join(out)


def split_cn_suffix(name_cn: str) -> tuple[str, str]:
    # Order longest first
    for suf in (
        "特别行政区", "自治州", "自治县", "自治旗", "林区", "地区", "矿区", "特区", "堂区", "填海区",
        "市", "区", "县", "盟", "旗"
    ):
        if name_cn.endswith(suf) and len(name_cn) > len(suf):
            return name_cn[: -len(suf)], suf
    return name_cn, ""


def cn_short_stem(base_cn: str) -> str:
    stem = base_cn
    for eth in sorted(CN_ETHNIC_WORDS, key=len, reverse=True):
        if stem.endswith(eth) and len(stem) > len(eth):
            stem = stem[: -len(eth)]
            break
    # Strip trailing '族' if left behind
    return stem


def cn_to_english(adcode: str, name_cn: str, base_cn: str, suf_cn: str, pinyin_map: dict[str, str]) -> tuple[str, list[str]]:
    if adcode in CN_SPECIAL_EN:
        full_en, extra = CN_SPECIAL_EN[adcode]
        return full_en, extra

    stem_cn = cn_short_stem(base_cn)
    if stem_cn in PINYIN_CHAR_FIX:
        py = PINYIN_CHAR_FIX[stem_cn]
    elif base_cn in PINYIN_CHAR_FIX:
        py = PINYIN_CHAR_FIX[base_cn]
    else:
        parts = []
        for ch in stem_cn:
            if ch in PINYIN_CHAR_FIX and len(ch) == 1 and ch != "六":
                parts.append(PINYIN_CHAR_FIX[ch])
            else:
                parts.append(pinyin_map.get(ch, ch))
        py = "".join(parts)

    py_cap = py.capitalize() if py else name_cn
    suf_en_map = {
        "市": "City",
        "区": "District",
        "县": "County",
        "地区": "Prefecture",
        "自治州": "Autonomous Prefecture",
        "自治县": "Autonomous County",
        "自治旗": "Autonomous Banner",
        "盟": "League",
        "旗": "Banner",
        "林区": "Forestry District",
        "特区": "Special District",
        "堂区": "Parish",
    }
    suf_en = suf_en_map.get(suf_cn, "")
    full_en = f"{py_cap} {suf_en}".strip() if suf_en else py_cap
    extras = [py_cap] if py_cap != full_en else []
    return full_en, extras


def to_polygonal(geom):
    geom = make_valid(geom)
    if geom.geom_type in ("Polygon", "MultiPolygon"):
        return geom
    polys = []
    for sub in getattr(geom, "geoms", []):
        if sub.geom_type == "Polygon":
            polys.append(sub)
        elif sub.geom_type == "MultiPolygon":
            polys.extend(sub.geoms)
    if len(polys) == 1:
        return polys[0]
    if len(polys) > 1:
        return MultiPolygon(polys)
    return Polygon()


def _clean_int_ring(pts):
    """Deduplicate consecutive vertices and remove zero-width spikes A-B-A on closed integer ring."""
    if not pts:
        return None
    ring = []
    for p in pts:
        if not ring or ring[-1] != p:
            ring.append(p)
    if len(ring) >= 2 and ring[0] == ring[-1]:
        ring.pop()
    changed = True
    while changed and len(ring) >= 3:
        changed = False
        n = len(ring)
        for i in range(n):
            if ring[i] == ring[(i + 1) % n]:
                ring.pop(i)
                changed = True
                break
            if len(ring) >= 3 and ring[(i - 1) % n] == ring[(i + 1) % n]:
                ring.pop(i)
                changed = True
                break
    if len(ring) < 3:
        return None
    ring.append(ring[0])
    return ring


def encode_int_shared_topojson(int_features: list[tuple[str, dict, list[list[list[tuple[int, int]]]]]], transform: dict) -> dict:
    """Encode features whose polygon rings are already in integer grid space into a shared-arc TopoJSON."""
    adj = defaultdict(set)
    for _, _, p_rings in int_features:
        for rings in p_rings:
            for r in rings:
                for i in range(len(r) - 1):
                    u, v = r[i], r[i + 1]
                    if u != v:
                        adj[u].add(v)
                        adj[v].add(u)

    junctions = {v for v, nbrs in adj.items() if len(nbrs) != 2}
    arc_map = {}
    arcs = []

    def intern_arc(pts):
        t = tuple(pts)
        tr = t[::-1]
        if t in arc_map:
            return arc_map[t]
        if tr in arc_map:
            return ~arc_map[tr]
        idx = len(arcs)
        arc_map[t] = idx
        deltas = [[t[0][0], t[0][1]]]
        for i in range(1, len(t)):
            deltas.append([t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1]])
        arcs.append(deltas)
        return idx

    def ring_to_arc_idxs(r):
        open_pts = r[:-1]
        n = len(open_pts)
        j_idxs = [i for i, pt in enumerate(open_pts) if pt in junctions]
        if not j_idxs:
            min_i = min(range(n), key=lambda i: open_pts[i])
            rot = open_pts[min_i:] + open_pts[:min_i]
            return [intern_arc(rot + [rot[0]])]
        out = []
        k = len(j_idxs)
        for m in range(k):
            a = j_idxs[m]
            b = j_idxs[(m + 1) % k]
            seg = open_pts[a : b + 1] if b > a else open_pts[a:] + open_pts[: b + 1]
            if len(seg) >= 2:
                out.append(intern_arc(seg))
        return out

    geometries = []
    for fid, props, p_rings in int_features:
        poly_arcs = []
        for rings in p_rings:
            r_arcs = [ring_to_arc_idxs(r) for r in rings]
            if r_arcs and r_arcs[0]:
                poly_arcs.append(r_arcs)
        if len(poly_arcs) == 1:
            geometries.append({"type": "Polygon", "id": fid, "properties": props, "arcs": poly_arcs[0]})
        elif len(poly_arcs) > 1:
            geometries.append({"type": "MultiPolygon", "id": fid, "properties": props, "arcs": poly_arcs})

    return {
        "type": "Topology",
        "transform": transform,
        "objects": {
            "regions": {
                "type": "GeometryCollection",
                "geometries": geometries,
            }
        },
        "arcs": arcs,
    }


def encode_shared_topojson(features: list[tuple[str, dict, object]], quant: int = 200000) -> dict:
    """Quantize a valid polygonal coverage onto an integer grid and encode as shared-arc TopoJSON."""
    all_bounds = [g.bounds for _, _, g in features if g and not g.is_empty]
    minx = min(b[0] for b in all_bounds)
    miny = min(b[1] for b in all_bounds)
    maxx = max(b[2] for b in all_bounds)
    maxy = max(b[3] for b in all_bounds)
    sx = (maxx - minx) / quant if maxx > minx else 1.0
    sy = (maxy - miny) / quant if maxy > miny else 1.0
    transform = {"scale": [sx, sy], "translate": [minx, miny]}

    # Transform to integer grid and apply exact GEOS snap-rounding (grid_size=1.0) so all vertices
    # are guaranteed valid integers without micro-crossings!
    int_geoms = []
    meta = []
    for fid, props, geom in features:
        geom = to_polygonal(geom)
        scaled = shapely.transform(geom, lambda c: (c - [minx, miny]) / [sx, sy])
        ig = to_polygonal(shapely.set_precision(scaled, 1.0))
        int_geoms.append(ig)
        meta.append((fid, props))

    for _ in range(3):
        if shapely.coverage_is_valid(int_geoms):
            break
        int_geoms = [to_polygonal(g) for g in shapely.coverage_clean(int_geoms, gap_width=0.0, snapping_distance=0.0)]
        int_geoms = [to_polygonal(shapely.set_precision(g, 1.0)) for g in int_geoms]

    # Fill any microscopic quantization-induced 1-2 grid cell interior sliver holes
    u_int = shapely.coverage_union_all(int_geoms)
    for p in ([u_int] if u_int.geom_type == "Polygon" else getattr(u_int, "geoms", [])):
        for h in p.interiors:
            hp = Polygon(h)
            if hp.area <= 100.0:
                best_i, best_len = -1, 0.0
                for i, g in enumerate(int_geoms):
                    if g.intersects(hp):
                        ln = g.boundary.intersection(hp.boundary).length
                        if ln > best_len:
                            best_len = ln
                            best_i = i
                if best_i >= 0:
                    int_geoms[best_i] = to_polygonal(shapely.set_precision(int_geoms[best_i].union(hp), 1.0))

    int_features = []
    for (fid, props), geom in zip(meta, int_geoms):
        polys = [geom] if geom.geom_type == "Polygon" else (list(geom.geoms) if geom.geom_type == "MultiPolygon" else [])
        p_rings = []
        for poly in polys:
            ext = _clean_int_ring([(int(round(x)), int(round(y))) for x, y in poly.exterior.coords])
            if not ext:
                continue
            rings = [ext]
            for h in poly.interiors:
                hr = _clean_int_ring([(int(round(x)), int(round(y))) for x, y in h.coords])
                if hr:
                    rings.append(hr)
            p_rings.append(rings)
        int_features.append((fid, props, p_rings))

    return encode_int_shared_topojson(int_features, transform)


def decode_topo_geoms(topo: dict, integer_space: bool = False) -> dict[str, object]:
    """Decode TopoJSON 'regions' geometries into Shapely polygons (integer grid or lon/lat)."""
    sx, sy = topo["transform"]["scale"]
    tx, ty = topo["transform"]["translate"]
    arcs = topo["arcs"]

    def dec_arc(idx: int):
        rev = idx < 0
        raw = arcs[~idx if rev else idx]
        pts = []
        x = y = 0
        for dx, dy in raw:
            x += dx
            y += dy
            pts.append((x, y) if integer_space else (x * sx + tx, y * sy + ty))
        if rev:
            pts.reverse()
        return pts

    def dec_ring(aidxs):
        ring = []
        for i, ai in enumerate(aidxs):
            pts = dec_arc(ai)
            ring.extend(pts[1:] if i > 0 and pts else pts)
        return ring

    out = {}
    for g in topo["objects"]["regions"]["geometries"]:
        fid = str(g.get("id") or (g.get("properties") or {}).get("c") or (g.get("properties") or {}).get("code"))
        raw_polys = [g["arcs"]] if g["type"] == "Polygon" else g["arcs"]
        polys = []
        for pa in raw_polys:
            ext = dec_ring(pa[0])
            if len(ext) < 4:
                continue
            holes = [hr for h in pa[1:] if len(hr := dec_ring(h)) >= 4]
            p = to_polygonal(Polygon(ext, holes))
            if p.geom_type == "Polygon":
                polys.append(p)
            elif p.geom_type == "MultiPolygon":
                polys.extend(p.geoms)
        out[fid] = MultiPolygon(polys) if len(polys) > 1 else (polys[0] if polys else Polygon())
    return out


def dissolve_topo_to_parent(sub2_topo: dict, parent_key_fn, parent_props_fn) -> dict:
    """Dissolve sub2 TopoJSON into parent sub1 TopoJSON in exact integer space with identical transform."""
    int_geoms = decode_topo_geoms(sub2_topo, integer_space=True)
    by_parent = defaultdict(list)
    for fid, geom in int_geoms.items():
        by_parent[parent_key_fn(fid)].append(geom)

    int_features = []
    for pid in sorted(by_parent.keys()):
        merged = to_polygonal(shapely.coverage_union_all(by_parent[pid]))
        polys = [merged] if merged.geom_type == "Polygon" else (list(merged.geoms) if merged.geom_type == "MultiPolygon" else [])
        p_rings = []
        for poly in polys:
            ext = _clean_int_ring([(int(round(x)), int(round(y))) for x, y in poly.exterior.coords])
            if not ext:
                continue
            rings = [ext]
            for h in poly.interiors:
                hr = _clean_int_ring([(int(round(x)), int(round(y))) for x, y in h.coords])
                if hr:
                    rings.append(hr)
            p_rings.append(rings)
        int_features.append((pid, parent_props_fn(pid), p_rings))

    return encode_int_shared_topojson(int_features, sub2_topo["transform"])


def verify_sub1_sub2_topology(label: str, sub1_topo: dict, sub2_topo: dict, parent_key_fn):
    """Strict topological verification on decoded TopoJSON: zero overlaps, zero holes, exact parent alignment."""
    s2 = decode_topo_geoms(sub2_topo, integer_space=True)
    s1 = decode_topo_geoms(sub1_topo, integer_space=True)
    assert all(not g.is_empty and g.area > 0 for g in s2.values()), f"[{label}] Empty sub2 geometry detected!"
    assert all(not g.is_empty and g.area > 0 for g in s1.values()), f"[{label}] Empty sub1 geometry detected!"
    assert shapely.coverage_is_valid(list(s2.values())), f"[{label}] Decoded sub2 is NOT a valid coverage!"
    assert shapely.coverage_is_valid(list(s1.values())), f"[{label}] Decoded sub1 is NOT a valid coverage!"

    u2 = shapely.coverage_union_all(list(s2.values()))
    holes = sum(len(p.interiors) for p in ([u2] if u2.geom_type == "Polygon" else u2.geoms))
    assert holes == 0, f"[{label}] Decoded sub2 union still has {holes} interior holes!"

    by_parent = defaultdict(list)
    for fid, g in s2.items():
        by_parent[parent_key_fn(fid)].append(g)
    assert set(by_parent.keys()) == set(s1.keys()), f"[{label}] Parent ID mismatch!"
    max_diff = 0.0
    for pid, kids in by_parent.items():
        u_kids = to_polygonal(shapely.coverage_union_all(kids))
        p_geom = to_polygonal(s1[pid])
        diff_area = u_kids.symmetric_difference(p_geom).area
        if diff_area > max_diff:
            max_diff = diff_area
    assert max_diff == 0.0, f"[{label}] sub1 vs dissolved sub2 mismatch: max_diff={max_diff}"
    print(f"[{label}] VERIFIED: sub2={len(s2)} geoms, sub1={len(s1)} geoms, valid_coverage=True, holes=0, max_parent_diff={max_diff}")


def replace_js_topo_var(js_path: Path, var_name: str, topo_obj: dict):
    """Replace `const <var_name> = {...};` inside an existing pack JS file."""
    txt = js_path.read_text(encoding="utf-8")
    pattern = re.compile(rf"(const\s+{re.escape(var_name)}\s*=\s*)\{{.*?\}}(;)", re.S)
    new_json = json.dumps(topo_obj, ensure_ascii=False, separators=(",", ":"))
    new_txt, count = pattern.subn(lambda m: m.group(1) + new_json + m.group(2), txt, count=1)
    assert count == 1, f"Failed to locate `const {var_name} = {{...}};` in {js_path}"
    js_path.write_text(new_txt, encoding="utf-8")
    print(f"[PACK] Updated {var_name} in {js_path.name} ({js_path.stat().st_size / 1024:.1f} KB)")


def build_china_sub2(s2t_char, s2t_phrase, t2jp_char, pinyin_map):
    print("[CN sub2] Fetching Aliyun DataV 100000_full_city.json ...")
    raw = json.loads(fetch_text("https://geo.datav.aliyun.com/areas_v3/bound/100000_full_city.json", timeout=45))
    raw_entries = []

    for feat in raw["features"]:
        props = feat.get("properties") or {}
        adcode = str(props.get("adcode") or "").strip()
        if not adcode or adcode == "100000_JD" or adcode.startswith("71"):
            continue
        prov_prefix = adcode[:2]
        if prov_prefix not in CN_PROV_BY_PREFIX:
            continue
        name_cn = str(props.get("name") or "").strip()
        if not name_cn:
            continue

        geom = to_polygonal(shape(feat["geometry"]))
        # Drop tiny detached coastal rocks (<0.0005 sq deg) from multi-polygon non-HK/Macau units
        if geom.geom_type == "MultiPolygon" and not adcode.startswith(("81", "82")):
            ps = sorted(geom.geoms, key=lambda p: p.area, reverse=True)
            keep = [ps[0]] + [p for p in ps[1:] if p.area >= 0.0005]
            geom = MultiPolygon(keep) if len(keep) > 1 else keep[0]

        raw_entries.append((adcode, prov_prefix, name_cn, props, geom))

    print(f"[CN sub2] Cleaning polygonal coverage ({len(raw_entries)} divisions) to remove overlaps & holes...")
    geoms = [e[4] for e in raw_entries]
    cleaned = list(shapely.coverage_clean(geoms, gap_width=0.03, snapping_distance=0.0005))

    # Fill any remaining inland enclave holes (e.g. Xinjiang XPCC slivers) into their longest-border neighbor
    u = shapely.coverage_union_all(cleaned)
    for p in ([u] if u.geom_type == "Polygon" else u.geoms):
        for h in p.interiors:
            hp = Polygon(h)
            best_i, best_len = -1, 0.0
            for i, g in enumerate(cleaned):
                if g.intersects(hp):
                    ln = g.boundary.intersection(hp.boundary).length
                    if ln > best_len:
                        best_len = ln
                        best_i = i
            if best_i >= 0:
                cleaned[best_i] = to_polygonal(cleaned[best_i].union(hp))

    cleaned = list(shapely.coverage_clean(cleaned, gap_width=0.0, snapping_distance=0.0))
    # Uniform topological simplification preserves shared edges with zero overlaps and zero gaps
    simplified = list(shapely.coverage_simplify(cleaned, tolerance=0.01))

    topo_features = []
    rows = []
    for (adcode, prov_prefix, name_cn, props, _), simp in zip(raw_entries, simplified):
        _, prov_tw, _ = CN_PROV_BY_PREFIX[prov_prefix]
        parent_id = f"cn_{prov_prefix}0000"

        rep = simp.representative_point()
        center = props.get("centroid") or props.get("center")
        if center and len(center) == 2:
            lng, lat = round(float(center[0]), 4), round(float(center[1]), 4)
        else:
            lng, lat = round(float(rep.x), 4), round(float(rep.y), 4)

        base_cn, suf_cn = split_cn_suffix(name_cn)
        stem_cn = cn_short_stem(base_cn)
        name_tw = s2t_cn_place(name_cn, s2t_char, s2t_phrase)
        suf_tw = s2t_cn_place(suf_cn, s2t_char, s2t_phrase)
        base_tw = name_tw[: -len(suf_tw)] if suf_tw and name_tw.endswith(suf_tw) else name_tw
        stem_tw = s2t_cn_place(stem_cn, s2t_char, s2t_phrase)
        name_ja = t2ja_place(name_tw, t2jp_char)
        name_en, en_extras = cn_to_english(adcode, name_cn, base_cn, suf_cn, pinyin_map)

        extra_aliases = []
        if stem_tw and stem_tw != base_tw:
            extra_aliases.append(stem_tw)
        if stem_cn and stem_cn != base_cn and stem_cn != stem_tw:
            extra_aliases.append(stem_cn)
        if name_cn != name_tw:
            extra_aliases.append(name_cn)
        if base_cn != base_tw:
            extra_aliases.append(base_cn)
        if name_ja != name_tw and name_ja != name_cn:
            extra_aliases.append(name_ja)
        for ex in en_extras:
            if ex and ex not in extra_aliases:
                extra_aliases.append(ex)

        topo_features.append((adcode, {"c": adcode}, simp))
        # Compact row: [adcode, parentSub1Id, countyNameTw, townNameTw, baseNameTw, suffixTw, townNameCn, townNameJa, townNameEn, lat, lng, extraAliases]
        rows.append([
            adcode,
            parent_id,
            prov_tw,
            name_tw,
            base_tw,
            suf_tw,
            name_cn,
            name_ja,
            name_en,
            lat,
            lng,
            extra_aliases,
        ])

    topo = encode_shared_topojson(topo_features, quant=200000)
    prov_topo = dissolve_topo_to_parent(
        topo,
        parent_key_fn=lambda adcode: f"{adcode[:2]}0000",
        parent_props_fn=lambda pid: {"code": pid},
    )
    verify_sub1_sub2_topology("CN", prov_topo, topo, parent_key_fn=lambda adcode: f"{adcode[:2]}0000")
    print(f"[CN sub2] Built {len(rows)} items, {len(topo['objects']['regions']['geometries'])} geometries, {len(topo['arcs'])} shared arcs")
    replace_js_topo_var(OUT_DIR / "cn-prov-pack.js", "CN_TOPO_DATA", prov_topo)

    js_code = f"""// =========================================================================
// SUB2 MAP DATA: CHINA PREFECTURE-LEVEL & MUNICIPALITY DIVISIONS (cn_prov -> sub2)
// {len(rows)} official second-level divisions across 33 provincial-level units
// Source: Aliyun DataV GeoAtlas (excluding Taiwan 710000); file:// compatible.
// =========================================================================
(function () {{
  "use strict";
  window.GEOMASTER_SUB2_DATA = window.GEOMASTER_SUB2_DATA || {{}};

  // Row: [adcode, parentSub1Id, countyNameTw, townNameTw, baseNameTw, suffixTw, townNameCn, townNameJa, townNameEn, lat, lng, extraAliases]
  const RAW_ROWS = {json.dumps(rows, ensure_ascii=False, separators=(",", ":"))};
  const TOPO_DATA = {json.dumps(topo, ensure_ascii=False, separators=(",", ":"))};

  const ITEMS = RAW_ROWS.map(function (r) {{
    const adcode = r[0];
    const parentSub1Id = r[1];
    const countyName = r[2];
    const townName = r[3];
    const baseName = r[4];
    const suffix = r[5];
    const nameCn = r[6];
    const nameJa = r[7];
    const nameEn = r[8];
    const lat = r[9];
    const lng = r[10];
    const extras = r[11] || [];
    const aliases = [townName, baseName, nameEn].concat(extras);
    const exactAliases = [townName, nameCn, nameJa, nameEn].filter(Boolean);
    return {{
      id: "cn2_" + adcode,
      code: adcode,
      parentSub1Id: parentSub1Id,
      countyName: countyName,
      townName: townName,
      baseName: baseName,
      suffix: suffix,
      fullCountyTown: countyName + townName,
      lat: lat,
      lng: lng,
      i18n: {{
        "zh-TW": townName,
        "zh-HK": townName,
        "zh-CN": nameCn,
        "ja": nameJa,
        "en-US": nameEn
      }},
      aliases: aliases,
      exactAliases: exactAliases
    }};
  }});

  const ITEM_BY_CODE = new Map();
  const ITEM_BY_ID = new Map();
  for (let i = 0; i < ITEMS.length; i++) {{
    ITEM_BY_CODE.set(ITEMS[i].code, ITEMS[i]);
    ITEM_BY_ID.set(ITEMS[i].id, ITEMS[i]);
  }}

  window.GEOMASTER_SUB2_DATA.cn_prov = {{
    packId: "cn_prov",
    levelId: "sub2",
    count: ITEMS.length,
    items: ITEMS,
    topoData: TOPO_DATA,
    topoObjectKey: "regions",
    quickSuffixes: ["市", "區", "縣", "自治州", "地區", "盟", "林區", "堂區"],
    pinDropScaleKm: 65,
    matchFeatureToItem: function (props, feat) {{
      const p = props || (feat && feat.properties) || {{}};
      const c = p.c != null ? String(p.c) : (p.adcode != null ? String(p.adcode) : (feat && feat.id != null ? String(feat.id) : ""));
      if (c && ITEM_BY_CODE.has(c)) return ITEM_BY_CODE.get(c);
      if (p.id && ITEM_BY_ID.has(String(p.id))) return ITEM_BY_ID.get(String(p.id));
      return null;
    }}
  }};
}})();
"""
    out_path = OUT_DIR / "cn-sub2-pack.js"
    out_path.write_text(js_code, encoding="utf-8")
    print(f"[CN sub2] Wrote {out_path.name} ({out_path.stat().st_size / 1024:.1f} KB)")


# =========================================================================
# JAPAN PREFECTURE METADATA (Aligned 1:1 with data/packs/jp-pref-pack.js)
# =========================================================================
JP_PREF_BY_CODE = {
    "01": ("jp_hokkaido", "北海道"),
    "02": ("jp_aomori", "青森縣"),
    "03": ("jp_iwate", "岩手縣"),
    "04": ("jp_miyagi", "宮城縣"),
    "05": ("jp_akita", "秋田縣"),
    "06": ("jp_yamagata", "山形縣"),
    "07": ("jp_fukushima", "福島縣"),
    "08": ("jp_ibaraki", "茨城縣"),
    "09": ("jp_tochigi", "栃木縣"),
    "10": ("jp_gunma", "群馬縣"),
    "11": ("jp_saitama", "埼玉縣"),
    "12": ("jp_chiba", "千葉縣"),
    "13": ("jp_tokyo", "東京都"),
    "14": ("jp_kanagawa", "神奈川縣"),
    "15": ("jp_niigata", "新潟縣"),
    "16": ("jp_toyama", "富山縣"),
    "17": ("jp_ishikawa", "石川縣"),
    "18": ("jp_fukui", "福井縣"),
    "19": ("jp_yamanashi", "山梨縣"),
    "20": ("jp_nagano", "長野縣"),
    "21": ("jp_gifu", "岐阜縣"),
    "22": ("jp_shizuoka", "靜岡縣"),
    "23": ("jp_aichi", "愛知縣"),
    "24": ("jp_mie", "三重縣"),
    "25": ("jp_shiga", "滋賀縣"),
    "26": ("jp_kyoto", "京都府"),
    "27": ("jp_osaka", "大阪府"),
    "28": ("jp_hyogo", "兵庫縣"),
    "29": ("jp_nara", "奈良縣"),
    "30": ("jp_wakayama", "和歌山縣"),
    "31": ("jp_tottori", "鳥取縣"),
    "32": ("jp_shimane", "島根縣"),
    "33": ("jp_okayama", "岡山縣"),
    "34": ("jp_hiroshima", "廣島縣"),
    "35": ("jp_yamaguchi", "山口縣"),
    "36": ("jp_tokushima", "德島縣"),
    "37": ("jp_kagawa", "香川縣"),
    "38": ("jp_ehime", "愛媛縣"),
    "39": ("jp_kochi", "高知縣"),
    "40": ("jp_fukuoka", "福岡縣"),
    "41": ("jp_saga", "佐賀縣"),
    "42": ("jp_nagasaki", "長崎縣"),
    "43": ("jp_kumamoto", "熊本縣"),
    "44": ("jp_oita", "大分縣"),
    "45": ("jp_miyazaki", "宮崎縣"),
    "46": ("jp_kagoshima", "鹿兒島縣"),
    "47": ("jp_okinawa", "沖繩縣"),
}

# Japanese Hiragana city names with standard Chinese kanji renderings
JP_HIRA_TO_ZH = {
    "さいたま市": "埼玉市",
    "つくば市": "筑波市",
    "つくばみらい市": "筑波未來市",
    "かすみがうら市": "霞浦市",
    "ひたちなか市": "常陸那珂市",
    "みどり市": "綠市",
    "あきる野市": "秋留野市",
    "いわき市": "磐城市",
    "さくら市": "櫻市",
    "かほく市": "河北市",
    "あわら市": "蘆原市",
    "あま市": "海部市",
    "みよし市": "三好市",
    "いなべ市": "員辨市",
    "いすみ市": "夷隅市",
    "たつの市": "龍野市",
    "さぬき市": "讚岐市",
    "うきは市": "浮羽市",
    "みやま市": "三山市",
    "みやこ町": "京都町",
    "うるま市": "宇流麻市",
    "えびの市": "蝦野市",
    "いちき串木野市": "市來串木野市",
    "南さつま市": "南薩摩市",
    "にかほ市": "仁賀保市",
    "つがる市": "津輕市",
    "むつ市": "陸奧市",
    "おいらせ町": "奧入瀨町",
    "ふじみ野市": "富士見野市",
    "ときがわ町": "都幾川町",
    "おおい町": "大飯町",
    "みなかみ町": "水上町",
    "いの町": "伊野町",
    "すさみ町": "周參見町",
    "かつらぎ町": "葛城町",
    "みなべ町": "南部町",
    "まんのう町": "滿濃町",
    "つるぎ町": "劍町",
    "さつま町": "薩摩町",
    "のぎ町": "野木町",
}


def decode_topo_geom_centroid(topo: dict, geom_obj: dict) -> tuple[float, float]:
    """Compute representative (lat, lng) directly from a TopoJSON Polygon/MultiPolygon."""
    sx, sy = topo["transform"]["scale"]
    tx, ty = topo["transform"]["translate"]
    arcs = topo["arcs"]

    def decode_arc(idx: int):
        rev = idx < 0
        raw = arcs[~idx if rev else idx]
        pts = []
        x = y = 0
        for dx, dy in raw:
            x += dx
            y += dy
            pts.append((x * sx + tx, y * sy + ty))
        if rev:
            pts.reverse()
        return pts

    def decode_ring(arc_idxs):
        ring = []
        for i, ai in enumerate(arc_idxs):
            pts = decode_arc(ai)
            if i > 0 and pts:
                ring.extend(pts[1:])
            else:
                ring.extend(pts)
        return ring

    gtype = geom_obj.get("type")
    arcs_data = geom_obj.get("arcs")
    if not gtype or not arcs_data:
        return None
    raw_polys = [arcs_data] if gtype == "Polygon" else arcs_data
    best_poly = None
    best_area = -1.0
    for p_arcs in raw_polys:
        ext = decode_ring(p_arcs[0])
        if len(ext) < 4:
            continue
        try:
            poly = make_valid(Polygon(ext))
            if poly.area > best_area:
                best_area = poly.area
                best_poly = poly
        except Exception:
            continue
    if best_poly is not None and not best_poly.is_empty:
        pt = best_poly.representative_point()
        return round(float(pt.y), 4), round(float(pt.x), 4)
    return 35.68, 139.76


def build_japan_sub2(jp_to_tw_char, t2s_char):
    print("[JP sub2] Fetching SMRI s0010 N03-21_210101_designated_city.json + OtterSou 0-all.tsv ...")
    smri_url = "https://raw.githubusercontent.com/smartnews-smri/japan-topography/main/data/municipality/topojson/s0010/N03-21_210101_designated_city.json"
    smri = json.loads(fetch_text(smri_url, timeout=45))
    os_raw = fetch_text("https://raw.githubusercontent.com/OtterSou/japan-municipalities/main/0-all.tsv", timeout=30)

    os_map = {}
    for line in os_raw.splitlines()[1:]:
        cols = line.split("\t")
        if len(cols) >= 8:
            code = cols[0].strip()
            if code not in os_map or cols[7] in ("2", "3"):
                os_map[code] = cols

    sx, sy = smri["transform"]["scale"]
    tx, ty = smri["transform"]["translate"]
    smri_arcs = smri["arcs"]

    def dec_arc(idx: int):
        rev = idx < 0
        raw = smri_arcs[~idx if rev else idx]
        pts = []
        x = y = 0
        for dx, dy in raw:
            x += dx
            y += dy
            pts.append((x * sx + tx, y * sy + ty))
        if rev:
            pts.reverse()
        return pts

    def dec_ring(aidxs):
        ring = []
        for i, ai in enumerate(aidxs):
            pts = dec_arc(ai)
            ring.extend(pts[1:] if i > 0 and pts else pts)
        return ring

    src_geoms = smri["objects"]["N03-21_210101"]["geometries"]
    raw_entries = []
    seen_codes = set()

    for g in src_geoms:
        p = g.get("properties") or {}
        code = str(p.get("N03_007") or "").strip()
        n3 = p.get("N03_003") or ""
        n4 = p.get("N03_004") or ""
        if not code or code in seen_codes or "所属未定" in n3 or "所属未定" in n4:
            continue
        pref_code = code[:2]
        if pref_code not in JP_PREF_BY_CODE:
            continue
        if not g.get("type") or not g.get("arcs"):
            continue
        seen_codes.add(code)

        raw_polys = [g["arcs"]] if g["type"] == "Polygon" else g["arcs"]
        ps = []
        for pa in raw_polys:
            ext = dec_ring(pa[0])
            if len(ext) < 4:
                continue
            holes = [hr for h in pa[1:] if len(hr := dec_ring(h)) >= 4]
            poly = to_polygonal(Polygon(ext, holes))
            if poly.geom_type == "Polygon":
                ps.append(poly)
            elif poly.geom_type == "MultiPolygon":
                ps.extend(poly.geoms)
        geom = MultiPolygon(ps) if len(ps) > 1 else (ps[0] if ps else Polygon())
        raw_entries.append((code, pref_code, geom))

    print(f"[JP sub2] Topologically simplifying {len(raw_entries)} municipalities (s0010 -> coverage_simplify)...")
    geoms = [e[2] for e in raw_entries]
    if not shapely.coverage_is_valid(geoms):
        geoms = [to_polygonal(g) for g in shapely.coverage_clean(geoms, gap_width=0.0, snapping_distance=0.0)]
    simplified = list(shapely.coverage_simplify(geoms, tolerance=0.005))

    topo_features = []
    rows = []
    for (code, pref_code, _), simp in zip(raw_entries, simplified):
        _, pref_tw = JP_PREF_BY_CODE[pref_code]
        parent_id = f"jp_{pref_code}"
        os_cols = os_map[code]
        full_ja = os_cols[1].strip()
        full_kana = os_cols[2].strip()
        full_en = os_cols[3].strip()
        base_ja = os_cols[4].strip()
        base_kana = os_cols[5].strip()
        base_en = os_cols[6].strip()

        # Suffix in Japanese: 市 / 区 / 町 / 村
        suf_ja = full_ja[-1] if full_ja and full_ja[-1] in ("市", "区", "町", "村") else ""
        suf_tw = "區" if suf_ja == "区" else suf_ja

        # Convert Japanese Kanji -> Traditional Chinese (NEVER touching 埼 <-> 崎)
        if full_ja in JP_HIRA_TO_ZH:
            name_tw = JP_HIRA_TO_ZH[full_ja]
        else:
            name_tw = "".join(jp_to_tw_char.get(ch, ch) for ch in full_ja)
        base_tw = name_tw[: -len(suf_tw)] if suf_tw and name_tw.endswith(suf_tw) else name_tw

        # Traditional -> Simplified Chinese (NEVER touching 埼 <-> 崎)
        name_cn = "".join(t2s_char.get(ch, ch) for ch in name_tw)

        polys = [simp] if simp.geom_type == "Polygon" else list(simp.geoms)
        best_poly = max(polys, key=lambda poly: poly.area)
        pt = best_poly.representative_point()
        lat, lng = round(float(pt.y), 4), round(float(pt.x), 4)

        topo_features.append((code, {"c": code}, simp))
        # Compact row: [code, parentSub1Id, countyNameTw, townNameTw, baseNameTw, suffixTw, townNameJa, townNameCn, townNameEn, baseEn, fullKana, baseKana, lat, lng]
        rows.append([
            code,
            parent_id,
            pref_tw,
            name_tw,
            base_tw,
            suf_tw,
            full_ja,
            name_cn,
            full_en,
            base_en,
            full_kana,
            base_kana,
            lat,
            lng,
        ])

    compact_topo = encode_shared_topojson(topo_features, quant=150000)
    pref_topo = dissolve_topo_to_parent(
        compact_topo,
        parent_key_fn=lambda code: code[:2],
        parent_props_fn=lambda pid: {"code": pid},
    )
    verify_sub1_sub2_topology("JP", pref_topo, compact_topo, parent_key_fn=lambda code: code[:2])
    print(f"[JP sub2] Built {len(rows)} items, {len(compact_topo['objects']['regions']['geometries'])} geometries, {len(compact_topo['arcs'])} shared arcs")
    replace_js_topo_var(OUT_DIR / "jp-pref-pack.js", "JP_TOPO_DATA", pref_topo)

    js_code = f"""// =========================================================================
// SUB2 MAP DATA: JAPAN MUNICIPALITIES (jp_pref -> sub2)
// {len(rows)} official municipalities across all 47 prefectures
// Sources: MLIT N03 via smartnews-smri/japan-topography (CC BY 4.0) &
//          OtterSou/japan-municipalities (GSI English & Hiragana). file:// compatible.
// =========================================================================
(function () {{
  "use strict";
  window.GEOMASTER_SUB2_DATA = window.GEOMASTER_SUB2_DATA || {{}};

  // Row: [code, parentSub1Id, countyNameTw, townNameTw, baseNameTw, suffixTw, townNameJa, townNameCn, townNameEn, baseEn, fullKana, baseKana, lat, lng]
  const RAW_ROWS = {json.dumps(rows, ensure_ascii=False, separators=(",", ":"))};
  const TOPO_DATA = {json.dumps(compact_topo, ensure_ascii=False, separators=(",", ":"))};

  const ITEMS = RAW_ROWS.map(function (r) {{
    const code = r[0];
    const parentSub1Id = r[1];
    const countyName = r[2];
    const townName = r[3];
    const baseName = r[4];
    const suffix = r[5];
    const nameJa = r[6];
    const nameCn = r[7];
    const nameEn = r[8];
    const baseEn = r[9];
    const fullKana = r[10];
    const baseKana = r[11];
    const lat = r[12];
    const lng = r[13];
    const baseJa = suffix && nameJa.length > 1 ? nameJa.slice(0, -1) : nameJa;
    const aliasSet = new Set([townName, baseName, nameJa, baseJa, nameCn, nameEn, baseEn, fullKana, baseKana].filter(Boolean));
    const exactSet = new Set([townName, nameJa, nameCn, nameEn, fullKana].filter(Boolean));
    return {{
      id: "jp2_" + code,
      code: code,
      parentSub1Id: parentSub1Id,
      countyName: countyName,
      townName: townName,
      baseName: baseName,
      suffix: suffix,
      fullCountyTown: countyName + townName,
      lat: lat,
      lng: lng,
      i18n: {{
        "zh-TW": townName,
        "zh-HK": townName,
        "zh-CN": nameCn,
        "ja": nameJa,
        "en-US": nameEn
      }},
      aliases: Array.from(aliasSet),
      exactAliases: Array.from(exactSet)
    }};
  }});

  const ITEM_BY_CODE = new Map();
  const ITEM_BY_ID = new Map();
  for (let i = 0; i < ITEMS.length; i++) {{
    ITEM_BY_CODE.set(ITEMS[i].code, ITEMS[i]);
    ITEM_BY_ID.set(ITEMS[i].id, ITEMS[i]);
  }}

  window.GEOMASTER_SUB2_DATA.jp_pref = {{
    packId: "jp_pref",
    levelId: "sub2",
    count: ITEMS.length,
    items: ITEMS,
    topoData: TOPO_DATA,
    topoObjectKey: "regions",
    quickSuffixes: ["市", "區", "町", "村"],
    pinDropScaleKm: 30,
    matchFeatureToItem: function (props, feat) {{
      const p = props || (feat && feat.properties) || {{}};
      const c = p.c != null ? String(p.c) : (p.N03_007 != null ? String(p.N03_007) : (feat && feat.id != null ? String(feat.id) : ""));
      if (c && ITEM_BY_CODE.has(c)) return ITEM_BY_CODE.get(c);
      if (p.id && ITEM_BY_ID.has(String(p.id))) return ITEM_BY_ID.get(String(p.id));
      return null;
    }}
  }};
}})();
"""
    out_path = OUT_DIR / "jp-sub2-pack.js"
    out_path.write_text(js_code, encoding="utf-8")
    print(f"[JP sub2] Wrote {out_path.name} ({out_path.stat().st_size / 1024:.1f} KB)")


def main():
    print("Loading OpenCC & Pinyin dictionaries...")
    s2t_char = load_opencc_dict("https://raw.githubusercontent.com/BYVoid/OpenCC/master/data/dictionary/STCharacters.txt")
    s2t_phrase = load_opencc_dict("https://raw.githubusercontent.com/BYVoid/OpenCC/master/data/dictionary/STPhrases.txt")
    t2s_char = load_opencc_dict("https://raw.githubusercontent.com/BYVoid/OpenCC/master/data/dictionary/TSCharacters.txt")
    jp_raw = load_opencc_dict("https://raw.githubusercontent.com/BYVoid/OpenCC/master/data/dictionary/JPShinjitaiCharacters.txt")
    # JPShinjitaiCharacters.txt maps Shinjitai -> Kyujitai (Traditional)
    jp_to_tw_char = {}
    t2jp_char = {}
    for shin, trad in jp_raw.items():
        if shin in ("埼", "崎", "台", "臺", "弁", "余", "予", "芸", "並"):
            continue
        jp_to_tw_char[shin] = trad
        if trad not in t2jp_char and trad not in ("埼", "崎"):
            t2jp_char[trad] = shin
    # Explicit verified Traditional -> Japanese Shinjitai mappings
    t2jp_char.update({
        "區": "区", "縣": "県", "廣": "広", "澤": "沢", "濱": "浜", "櫻": "桜",
        "榮": "栄", "驛": "駅", "繩": "縄", "兒": "児", "德": "徳", "靜": "静",
        "關": "関", "國": "国", "豐": "豊", "寶": "宝", "鹽": "塩", "邊": "辺",
        "氣": "気", "龜": "亀", "淺": "浅", "滿": "満", "黑": "黒", "齊": "斉",
        "齋": "斎", "會": "会", "條": "条", "來": "来", "萬": "万", "與": "与",
        "兩": "両", "臺": "台", "灣": "湾", "溫": "温", "濟": "済", "漢": "漢",
        "鎮": "鎮", "龍": "竜", "圖": "図", "團": "団", "增": "増", "奧": "奥",
        "學": "学", "實": "実", "對": "対", "壽": "寿", "廳": "庁", "當": "当",
        "應": "応", "惠": "恵", "戰": "戦", "舊": "旧", "樣": "様", "權": "権",
        "橫": "横", "歐": "欧", "歷": "歴", "獨": "独", "狹": "狭", "產": "産",
        "畫": "画", "發": "発", "禮": "礼", "繪": "絵", "總": "総", "綠": "緑",
        "莊": "荘", "藏": "蔵", "觀": "観", "譯": "訳", "讀": "読", "輕": "軽",
        "鄉": "郷", "鐵": "鉄", "錢": "銭", "隱": "隠", "雜": "雑", "廈": "厦",
    })
    # Explicit verified JP Shinjitai -> Traditional Chinese overrides for Japanese place names
    jp_to_tw_char.update({
        "区": "區", "県": "縣", "広": "廣", "沢": "澤", "浜": "濱", "桜": "櫻",
        "栄": "榮", "駅": "驛", "縄": "繩", "児": "兒", "徳": "德", "静": "靜",
        "関": "關", "国": "國", "豊": "豐", "宝": "寶", "竜": "龍", "塩": "鹽",
        "渋": "澀", "滝": "瀧", "辺": "邊", "気": "氣", "亀": "龜", "浅": "淺",
        "満": "滿", "黒": "黑", "斉": "齊", "斎": "齋", "穂": "穗", "会": "會",
        "条": "條", "来": "來", "万": "萬", "与": "與", "両": "兩", "剣": "劍",
        "労": "勞", "区": "區", "厳": "嚴", "双": "雙", "図": "圖", "団": "團",
        "増": "增", "奥": "奧", "学": "學", "実": "實", "対": "對", "寿": "壽",
        "峡": "峽", "巣": "巢", "巻": "卷", "帯": "帶", "庁": "廳", "弥": "彌",
        "当": "當", "応": "應", "恵": "惠", "戦": "戰", "戸": "戶", "摂": "攝",
        "旧": "舊", "暁": "曉", "桧": "檜", "様": "樣", "権": "權", "横": "橫",
        "欧": "歐", "歩": "步", "歯": "齒", "歴": "歷", "瀬": "瀨", "湾": "灣",
        "焼": "燒", "営": "營", "独": "獨", "狭": "狹", "産": "產", "画": "畫",
        "発": "發", "真": "真", "砺": "礪", "礼": "禮", "稲": "稻", "糸": "絲",
        "絵": "繪", "総": "總", "緑": "綠", "聴": "聽", "荘": "莊", "蔵": "藏",
        "芦": "蘆", "蛍": "螢", "観": "觀", "訳": "譯", "読": "讀", "讃": "讚",
        "軽": "輕", "郷": "鄉", "鉄": "鐵", "銭": "錢", "隠": "隱", "雑": "雜",
        "覇": "霸", "ヶ": "ヶ", "ノ": "ノ", "ツ": "ツ",
    })
    # Safeguard 埼 / 崎 and 台
    jp_to_tw_char.pop("埼", None)
    jp_to_tw_char.pop("崎", None)
    t2s_char.pop("埼", None)
    t2s_char.pop("崎", None)
    t2s_char["臺"] = "台"
    t2s_char["區"] = "区"
    t2s_char["縣"] = "县"

    pinyin_map = load_pinyin_dict()

    build_china_sub2(s2t_char, s2t_phrase, t2jp_char, pinyin_map)
    build_japan_sub2(jp_to_tw_char, t2s_char)
    print("Done!")


if __name__ == "__main__":
    main()
