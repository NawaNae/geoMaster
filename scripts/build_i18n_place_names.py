#!/usr/bin/env python3
"""
Build data/i18n-place-names.js (pure vanilla JS, file:// compatible)
registering window.GEOMASTER_PLACE_I18N with official multilingual place names
for zh-TW, zh-HK, zh-CN, ja, and en-US across all GeoMaster map packs & POIs.

Authoritative sources:
- Taiwan 22 counties & 368 townships English: MOI via CityCountyData.json
- World 196 countries EN / JA: Node.js ICU/CLDR Intl.DisplayNames + official UN cleanups
- World 196 countries TW / HK / CN: world-countries-pack.js WORLD_LOCALE_OVERRIDES + OpenCC
- Traditional -> Simplified conversion: OpenCC TSCharacters.txt
- Curated official names for JP 47 prefectures, CN 33 provincial units, ROC 50 divisions,
  308 capitals, 166 landmarks, regions, subregions, and synthetic tiers.
"""

import glob
import json
import os
import re
import subprocess
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_PATH = os.path.join(ROOT, "data", "i18n-place-names.js")

TW_MOI_URL = "https://raw.githubusercontent.com/donma/TaiwanAddressCityAreaRoadChineseEnglishJSON/master/CityCountyData.json"
OPENCC_T2S_URL = "https://raw.githubusercontent.com/BYVoid/OpenCC/master/data/dictionary/TSCharacters.txt"

SUPPORTED_LOCALES = ["zh-TW", "zh-HK", "zh-CN", "ja", "en-US"]


def fetch_text(url):
    req = urllib.request.Request(url, headers={"User-Agent": "GeoMaster-i18n-Builder/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return resp.read().decode("utf-8")


# =========================================================================
# 1. ISO3 -> ISO2 MAPPING FOR ALL 196 WORLD COUNTRIES (for CLDR Intl.DisplayNames)
# =========================================================================
ISO3_TO_ISO2 = {
    "TWN": "TW", "JPN": "JP", "KOR": "KR", "PRK": "KP", "CHN": "CN", "MNG": "MN",
    "VNM": "VN", "LAO": "LA", "KHM": "KH", "THA": "TH", "MMR": "MM", "MYS": "MY",
    "SGP": "SG", "BRN": "BN", "IDN": "ID", "PHL": "PH", "TLS": "TL", "IND": "IN",
    "PAK": "PK", "BGD": "BD", "LKA": "LK", "NPL": "NP", "BTN": "BT", "MDV": "MV",
    "AFG": "AF", "KAZ": "KZ", "UZB": "UZ", "TKM": "TM", "KGZ": "KG", "TJK": "TJ",
    "IRN": "IR", "IRQ": "IQ", "SYR": "SY", "LBN": "LB", "ISR": "IL", "PSE": "PS",
    "JOR": "JO", "SAU": "SA", "YEM": "YE", "OMN": "OM", "ARE": "AE", "QAT": "QA",
    "BHR": "BH", "KWT": "KW", "TUR": "TR", "CYP": "CY", "GEO": "GE", "ARM": "AM",
    "AZE": "AZ", "GBR": "GB", "IRL": "IE", "ISL": "IS", "NOR": "NO", "SWE": "SE",
    "FIN": "FI", "DNK": "DK", "EST": "EE", "LVA": "LV", "LTU": "LT", "FRA": "FR",
    "DEU": "DE", "NLD": "NL", "BEL": "BE", "LUX": "LU", "CHE": "CH", "AUT": "AT",
    "MCO": "MC", "LIE": "LI", "ESP": "ES", "PRT": "PT", "AND": "AD", "ITA": "IT",
    "VAT": "VA", "SMR": "SM", "MLT": "MT", "GRC": "GR", "SVN": "SI", "HRV": "HR",
    "BIH": "BA", "SRB": "RS", "MNE": "ME", "MKD": "MK", "ALB": "AL", "POL": "PL",
    "CZE": "CZ", "SVK": "SK", "HUN": "HU", "ROU": "RO", "BGR": "BG", "MDA": "MD",
    "UKR": "UA", "BLR": "BY", "RUS": "RU", "EGY": "EG", "LBY": "LY", "TUN": "TN",
    "DZA": "DZ", "MAR": "MA", "SDN": "SD", "MRT": "MR", "MLI": "ML", "NER": "NE",
    "SEN": "SN", "GMB": "GM", "GNB": "GW", "GIN": "GN", "SLE": "SL", "LBR": "LR",
    "CIV": "CI", "BFA": "BF", "GHA": "GH", "TGO": "TG", "BEN": "BJ", "NGA": "NG",
    "CPV": "CV", "TCD": "TD", "CAF": "CF", "CMR": "CM", "GNQ": "GQ", "GAB": "GA",
    "COG": "CG", "COD": "CD", "STP": "ST", "AGO": "AO", "SSD": "SS", "ERI": "ER",
    "ETH": "ET", "DJI": "DJ", "SOM": "SO", "KEN": "KE", "UGA": "UG", "RWA": "RW",
    "BDI": "BI", "TZA": "TZ", "ZMB": "ZM", "MWI": "MW", "MOZ": "MZ", "ZWE": "ZW",
    "MDG": "MG", "COM": "KM", "MUS": "MU", "SYC": "SC", "NAM": "NA", "BWA": "BW",
    "ZAF": "ZA", "LSO": "LS", "SWZ": "SZ", "USA": "US", "CAN": "CA", "MEX": "MX",
    "BLZ": "BZ", "GTM": "GT", "HND": "HN", "SLV": "SV", "NIC": "NI", "CRI": "CR",
    "PAN": "PA", "CUB": "CU", "JAM": "JM", "HTI": "HT", "DOM": "DO", "BHS": "BS",
    "KNA": "KN", "ATG": "AG", "DMA": "DM", "LCA": "LC", "VCT": "VC", "BRB": "BB",
    "GRD": "GD", "TTO": "TT", "COL": "CO", "VEN": "VE", "GUY": "GY", "SUR": "SR",
    "BRA": "BR", "ECU": "EC", "PER": "PE", "BOL": "BO", "PRY": "PY", "URY": "UY",
    "ARG": "AR", "CHL": "CL", "AUS": "AU", "NZL": "NZ", "PNG": "PG", "FJI": "FJ",
    "SLB": "SB", "VUT": "VU", "WSM": "WS", "TON": "TO", "KIR": "KI", "FSM": "FM",
    "MHL": "MH", "PLW": "PW", "NRU": "NR", "TUV": "TV",
}

# Clean official overrides on top of Node CLDR Intl.DisplayNames for EN & JA
WORLD_CLDR_OVERRIDES = {
    "TWN": {"en": "Taiwan", "ja": "台湾"},
    "USA": {"en": "United States", "ja": "アメリカ合衆国"},
    "GBR": {"en": "United Kingdom", "ja": "イギリス"},
    "KOR": {"en": "South Korea", "ja": "韓国"},
    "PRK": {"en": "North Korea", "ja": "北朝鮮"},
    "VAT": {"en": "Vatican City", "ja": "バチカン市国"},
    "PSE": {"en": "Palestine", "ja": "パレスチナ"},
    "CIV": {"en": "Côte d'Ivoire", "ja": "コートジボワール"},
    "CZE": {"en": "Czechia", "ja": "チェコ"},
    "TUR": {"en": "Türkiye", "ja": "トルコ"},
    "SWZ": {"en": "Eswatini", "ja": "エスワティニ"},
    "MKD": {"en": "North Macedonia", "ja": "北マケドニア"},
    "CPV": {"en": "Cabo Verde", "ja": "カーボベルデ"},
    "TLS": {"en": "Timor-Leste", "ja": "東ティモール"},
    "COD": {"en": "Democratic Republic of the Congo", "ja": "コンゴ民主共和国"},
    "COG": {"en": "Republic of the Congo", "ja": "コンゴ共和国"},
    "STP": {"en": "São Tomé and Príncipe", "ja": "サントメ・プリンシペ"},
    "BIH": {"en": "Bosnia and Herzegovina", "ja": "ボスニア・ヘルツェゴビナ"},
    "ARE": {"en": "United Arab Emirates", "ja": "アラブ首長国連邦"},
    "MMR": {"en": "Myanmar", "ja": "ミャンマー"},
    "KNA": {"en": "Saint Kitts and Nevis", "ja": "セントクリストファー・ネイビス"},
    "ATG": {"en": "Antigua and Barbuda", "ja": "アンティグア・バーブーダ"},
    "VCT": {"en": "Saint Vincent and the Grenadines", "ja": "セントビンセント・グレナディーン"},
    "TTO": {"en": "Trinidad and Tobago", "ja": "トリニダード・トバゴ"},
    "LCA": {"en": "Saint Lucia", "ja": "セントルシア"},
    "FSM": {"en": "Micronesia", "ja": "ミクロネシア連邦"},
    "BHS": {"en": "Bahamas", "ja": "バハマ"},
    "GMB": {"en": "Gambia", "ja": "ガンビア"},
    "NLD": {"en": "Netherlands", "ja": "オランダ"},
    "PHL": {"en": "Philippines", "ja": "フィリピン"},
}

# =========================================================================
# 2. CURATED TABLES FOR JAPAN, CHINA, ROC 1945/49, REGIONS & TIERS
# =========================================================================

# Japan 47 prefectures: id -> (ja, en, cn)  [hk uses canonical item.townName]
JP_PREF_META = {
    "jp_01": ("北海道", "Hokkaido", "北海道"),
    "jp_02": ("青森県", "Aomori Prefecture", "青森县"),
    "jp_03": ("岩手県", "Iwate Prefecture", "岩手县"),
    "jp_04": ("宮城県", "Miyagi Prefecture", "宫城县"),
    "jp_05": ("秋田県", "Akita Prefecture", "秋田县"),
    "jp_06": ("山形県", "Yamagata Prefecture", "山形县"),
    "jp_07": ("福島県", "Fukushima Prefecture", "福岛县"),
    "jp_08": ("茨城県", "Ibaraki Prefecture", "茨城县"),
    "jp_09": ("栃木県", "Tochigi Prefecture", "栃木县"),
    "jp_10": ("群馬県", "Gunma Prefecture", "群马县"),
    "jp_11": ("埼玉県", "Saitama Prefecture", "埼玉县"),
    "jp_12": ("千葉県", "Chiba Prefecture", "千叶县"),
    "jp_13": ("東京都", "Tokyo", "东京都"),
    "jp_14": ("神奈川県", "Kanagawa Prefecture", "神奈川县"),
    "jp_15": ("新潟県", "Niigata Prefecture", "新潟县"),
    "jp_16": ("富山県", "Toyama Prefecture", "富山县"),
    "jp_17": ("石川県", "Ishikawa Prefecture", "石川县"),
    "jp_18": ("福井県", "Fukui Prefecture", "福井县"),
    "jp_19": ("山梨県", "Yamanashi Prefecture", "山梨县"),
    "jp_20": ("長野県", "Nagano Prefecture", "长野县"),
    "jp_21": ("岐阜県", "Gifu Prefecture", "岐阜县"),
    "jp_22": ("静岡県", "Shizuoka Prefecture", "静冈县"),
    "jp_23": ("愛知県", "Aichi Prefecture", "爱知县"),
    "jp_24": ("三重県", "Mie Prefecture", "三重县"),
    "jp_25": ("滋賀県", "Shiga Prefecture", "滋贺县"),
    "jp_26": ("京都府", "Kyoto Prefecture", "京都府"),
    "jp_27": ("大阪府", "Osaka Prefecture", "大阪府"),
    "jp_28": ("兵庫県", "Hyogo Prefecture", "兵库县"),
    "jp_29": ("奈良県", "Nara Prefecture", "奈良县"),
    "jp_30": ("和歌山県", "Wakayama Prefecture", "和歌山县"),
    "jp_31": ("鳥取県", "Tottori Prefecture", "鸟取县"),
    "jp_32": ("島根県", "Shimane Prefecture", "岛根县"),
    "jp_33": ("岡山県", "Okayama Prefecture", "冈山县"),
    "jp_34": ("広島県", "Hiroshima Prefecture", "广岛县"),
    "jp_35": ("山口県", "Yamaguchi Prefecture", "山口县"),
    "jp_36": ("徳島県", "Tokushima Prefecture", "德岛县"),
    "jp_37": ("香川県", "Kagawa Prefecture", "香川县"),
    "jp_38": ("愛媛県", "Ehime Prefecture", "爱媛县"),
    "jp_39": ("高知県", "Kochi Prefecture", "高知县"),
    "jp_40": ("福岡県", "Fukuoka Prefecture", "福冈县"),
    "jp_41": ("佐賀県", "Saga Prefecture", "佐贺县"),
    "jp_42": ("長崎県", "Nagasaki Prefecture", "长崎县"),
    "jp_43": ("熊本県", "Kumamoto Prefecture", "熊本县"),
    "jp_44": ("大分県", "Oita Prefecture", "大分县"),
    "jp_45": ("宮崎県", "Miyazaki Prefecture", "宫崎县"),
    "jp_46": ("鹿児島県", "Kagoshima Prefecture", "鹿儿岛县"),
    "jp_47": ("沖縄県", "Okinawa Prefecture", "冲绳县"),
}

JP_GROUPS = {
    "北海道": {"hk": "北海道", "cn": "北海道", "ja": "北海道", "en": "Hokkaido"},
    "東北": {"hk": "東北", "cn": "东北", "ja": "東北", "en": "Tohoku"},
    "關東": {"hk": "關東", "cn": "关东", "ja": "関東", "en": "Kanto"},
    "中部": {"hk": "中部", "cn": "中部", "ja": "中部", "en": "Chubu"},
    "近畿": {"hk": "近畿", "cn": "近畿", "ja": "近畿", "en": "Kinki"},
    "中國地方": {"hk": "中國地方", "cn": "中国地方", "ja": "中国地方", "en": "Chugoku"},
    "中國": {"hk": "中國", "cn": "中国", "ja": "中国", "en": "Chugoku"},
    "四國": {"hk": "四國", "cn": "四国", "ja": "四国", "en": "Shikoku"},
    "九州・沖繩": {"hk": "九州・沖繩", "cn": "九州・冲绳", "ja": "九州・沖縄", "en": "Kyushu & Okinawa"},
    "九州": {"hk": "九州", "cn": "九州", "ja": "九州", "en": "Kyushu"},
}

# China 33 provincial-level divisions: id -> (ja, en)  [hk = townName, cn = t2s(townName)]
CN_PROV_META = {
    "cn_110000": ("北京市", "Beijing"),
    "cn_120000": ("天津市", "Tianjin"),
    "cn_130000": ("河北省", "Hebei Province"),
    "cn_140000": ("山西省", "Shanxi Province"),
    "cn_150000": ("内モンゴル自治区", "Inner Mongolia Autonomous Region"),
    "cn_210000": ("遼寧省", "Liaoning Province"),
    "cn_220000": ("吉林省", "Jilin Province"),
    "cn_230000": ("黒竜江省", "Heilongjiang Province"),
    "cn_310000": ("上海市", "Shanghai"),
    "cn_320000": ("江蘇省", "Jiangsu Province"),
    "cn_330000": ("浙江省", "Zhejiang Province"),
    "cn_340000": ("安徽省", "Anhui Province"),
    "cn_350000": ("福建省", "Fujian Province"),
    "cn_360000": ("江西省", "Jiangxi Province"),
    "cn_370000": ("山東省", "Shandong Province"),
    "cn_410000": ("河南省", "Henan Province"),
    "cn_420000": ("湖北省", "Hubei Province"),
    "cn_430000": ("湖南省", "Hunan Province"),
    "cn_440000": ("広東省", "Guangdong Province"),
    "cn_450000": ("広西チワン族自治区", "Guangxi Zhuang Autonomous Region"),
    "cn_460000": ("海南省", "Hainan Province"),
    "cn_810000": ("香港特別行政区", "Hong Kong SAR"),
    "cn_820000": ("マカオ特別行政区", "Macau SAR"),
    "cn_500000": ("重慶市", "Chongqing"),
    "cn_510000": ("四川省", "Sichuan Province"),
    "cn_520000": ("貴州省", "Guizhou Province"),
    "cn_530000": ("雲南省", "Yunnan Province"),
    "cn_540000": ("チベット自治区", "Tibet Autonomous Region"),
    "cn_610000": ("陝西省", "Shaanxi Province"),
    "cn_620000": ("甘粛省", "Gansu Province"),
    "cn_630000": ("青海省", "Qinghai Province"),
    "cn_640000": ("寧夏回族自治区", "Ningxia Hui Autonomous Region"),
    "cn_650000": ("新疆ウイグル自治区", "Xinjiang Uyghur Autonomous Region"),
}

CN_GROUPS = {
    "華北": {"hk": "華北", "cn": "华北", "ja": "華北", "en": "North China"},
    "東北": {"hk": "東北", "cn": "东北", "ja": "東北", "en": "Northeast China"},
    "華東": {"hk": "華東", "cn": "华东", "ja": "華東", "en": "East China"},
    "華中": {"hk": "華中", "cn": "华中", "ja": "華中", "en": "Central China"},
    "華南": {"hk": "華南", "cn": "华南", "ja": "華南", "en": "South China"},
    "西南": {"hk": "西南", "cn": "西南", "ja": "西南", "en": "Southwest China"},
    "西北": {"hk": "西北", "cn": "西北", "ja": "西北", "en": "Northwest China"},
}

# ROC 1945/1949 50 divisions: id -> (ja, en)  [hk = townName, cn = t2s(townName)]
ROC_PROV_META = {
    "roc_jiangsu": ("江蘇省", "Jiangsu Province"),
    "roc_zhejiang": ("浙江省", "Zhejiang Province"),
    "roc_anhui": ("安徽省", "Anhui Province"),
    "roc_jiangxi": ("江西省", "Jiangxi Province"),
    "roc_hubei": ("湖北省", "Hubei Province"),
    "roc_hunan": ("湖南省", "Hunan Province"),
    "roc_sichuan": ("四川省", "Sichuan Province"),
    "roc_nanjing": ("南京市", "Nanjing"),
    "roc_shanghai": ("上海市", "Shanghai"),
    "roc_hankou": ("漢口市", "Hankou"),
    "roc_chongqing": ("重慶市", "Chongqing"),
    "roc_fujian": ("福建省", "Fujian Province"),
    "roc_taiwan": ("台湾省", "Taiwan Province"),
    "roc_guangdong": ("広東省", "Guangdong Province"),
    "roc_guangxi": ("広西省", "Guangxi Province"),
    "roc_yunnan": ("雲南省", "Yunnan Province"),
    "roc_guizhou": ("貴州省", "Guizhou Province"),
    "roc_hainan": ("海南特別行政区", "Hainan Special Administrative Region"),
    "roc_guangzhou": ("広州市", "Guangzhou"),
    "roc_hebei": ("河北省", "Hebei Province"),
    "roc_shandong": ("山東省", "Shandong Province"),
    "roc_henan": ("河南省", "Henan Province"),
    "roc_shanxi": ("山西省", "Shanxi Province"),
    "roc_shaanxi": ("陝西省", "Shaanxi Province"),
    "roc_gansu": ("甘粛省", "Gansu Province"),
    "roc_beiping": ("北平市", "Beiping"),
    "roc_tianjin": ("天津市", "Tianjin"),
    "roc_qingdao": ("青島市", "Qingdao"),
    "roc_xian": ("西安市", "Xi'an"),
    "roc_ningxia": ("寧夏省", "Ningxia Province"),
    "roc_suiyuan": ("綏遠省", "Suiyuan Province"),
    "roc_chahar": ("チャハル省", "Chahar Province"),
    "roc_rehe": ("熱河省", "Rehe Province"),
    "roc_mongolia": ("蒙古地方", "Mongolia Area"),
    "roc_liaoning": ("遼寧省", "Liaoning Province"),
    "roc_andong": ("安東省", "Andong Province"),
    "roc_liaobei": ("遼北省", "Liaobei Province"),
    "roc_jilin": ("吉林省", "Jilin Province"),
    "roc_songjiang": ("松江省", "Songjiang Province"),
    "roc_hejiang": ("合江省", "Hejiang Province"),
    "roc_heilongjiang": ("黒竜江省", "Heilongjiang Province"),
    "roc_nenjiang": ("嫩江省", "Nenjiang Province"),
    "roc_xingan": ("興安省", "Xing'an Province"),
    "roc_shenyang": ("瀋陽市", "Shenyang"),
    "roc_dalian": ("大連市", "Dalian"),
    "roc_harbin": ("ハルビン市", "Harbin"),
    "roc_xikang": ("西康省", "Xikang Province"),
    "roc_qinghai": ("青海省", "Qinghai Province"),
    "roc_xinjiang": ("新疆省", "Xinjiang Province"),
    "roc_tibet": ("チベット地方", "Tibet Area"),
}

ROC_GROUPS = {
    "華中": {"hk": "華中", "cn": "华中", "ja": "華中", "en": "Central China"},
    "華南": {"hk": "華南", "cn": "华南", "ja": "華南", "en": "South China"},
    "華北": {"hk": "華北", "cn": "华北", "ja": "華北", "en": "North China"},
    "塞北": {"hk": "塞北", "cn": "塞北", "ja": "塞北", "en": "Northern Frontier (Saibei)"},
    "東北": {"hk": "東北", "cn": "东北", "ja": "東北", "en": "Northeast China"},
    "西部": {"hk": "西部", "cn": "西部", "ja": "西部", "en": "Western China"},
}

WORLD_CONTINENTS = {
    "亞洲": {"hk": "亞洲", "cn": "亚洲", "ja": "アジア", "en": "Asia"},
    "歐洲": {"hk": "歐洲", "cn": "欧洲", "ja": "ヨーロッパ", "en": "Europe"},
    "非洲": {"hk": "非洲", "cn": "非洲", "ja": "アフリカ", "en": "Africa"},
    "北美洲": {"hk": "北美洲", "cn": "北美洲", "ja": "北アメリカ", "en": "North America"},
    "南美洲": {"hk": "南美洲", "cn": "南美洲", "ja": "南アメリカ", "en": "South America"},
    "大洋洲": {"hk": "大洋洲", "cn": "大洋洲", "ja": "オセアニア", "en": "Oceania"},
}

WORLD_SUBREGIONS = {
    "east_asia": {"hk": "東亞", "cn": "东亚", "ja": "東アジア", "en": "East Asia"},
    "southeast_asia": {"hk": "東南亞", "cn": "东南亚", "ja": "東南アジア", "en": "Southeast Asia"},
    "south_asia": {"hk": "南亞", "cn": "南亚", "ja": "南アジア", "en": "South Asia"},
    "central_asia": {"hk": "中亞", "cn": "中亚", "ja": "中央アジア", "en": "Central Asia"},
    "west_asia": {"hk": "西亞（中東）", "cn": "西亚（中东）", "ja": "西アジア（中東）", "en": "West Asia (Middle East)"},
    "north_europe": {"hk": "北歐", "cn": "北欧", "ja": "北ヨーロッパ", "en": "Northern Europe"},
    "west_europe": {"hk": "西歐", "cn": "西欧", "ja": "西ヨーロッパ", "en": "Western Europe"},
    "south_europe": {"hk": "南歐", "cn": "南欧", "ja": "南ヨーロッパ", "en": "Southern Europe"},
    "east_europe": {"hk": "東歐", "cn": "东欧", "ja": "東ヨーロッパ", "en": "Eastern Europe"},
    "north_africa": {"hk": "北非", "cn": "北非", "ja": "北アフリカ", "en": "Northern Africa"},
    "west_africa": {"hk": "西非", "cn": "西非", "ja": "西アフリカ", "en": "Western Africa"},
    "central_africa": {"hk": "中非", "cn": "中非", "ja": "中央アフリカ", "en": "Central Africa"},
    "east_africa": {"hk": "東非", "cn": "东非", "ja": "東アフリカ", "en": "Eastern Africa"},
    "south_africa_reg": {"hk": "南部非洲", "cn": "南部非洲", "ja": "南部アフリカ", "en": "Southern Africa"},
    "northern_america": {"hk": "北美", "cn": "北美", "ja": "北米", "en": "Northern America"},
    "central_america": {"hk": "中美洲", "cn": "中美洲", "ja": "中央アメリカ", "en": "Central America"},
    "caribbean": {"hk": "加勒比海", "cn": "加勒比海", "ja": "カリブ海", "en": "Caribbean"},
    "south_america_north": {"hk": "北部南美與安第斯", "cn": "北部南美与安第斯", "ja": "北部南米・アンデス", "en": "Northern South America & Andes"},
    "south_america_south": {"hk": "巴西與南錐", "cn": "巴西与南锥", "ja": "ブラジル・南コーン", "en": "Brazil & Southern Cone"},
    "anz": {"hk": "澳紐", "cn": "澳新", "ja": "オーストラリア・NZ", "en": "Australia & New Zealand"},
    "pacific_islands": {"hk": "太平洋島國", "cn": "太平洋岛国", "ja": "太平洋諸島", "en": "Pacific Islands"},
}

SPECIAL_TIERS = {
    "臺灣": {"hk": "臺灣", "cn": "台湾", "ja": "台湾", "en": "Taiwan"},
    "臺灣省": {"hk": "臺灣省", "cn": "台湾省", "ja": "台湾省", "en": "Taiwan Province"},
    "福建省": {"hk": "福建省", "cn": "福建省", "ja": "福建省", "en": "Fujian Province"},
    "臺灣省（現代）": {"hk": "臺灣省（現代）", "cn": "台湾省（现代）", "ja": "台湾省（現代）", "en": "Taiwan Province (Modern)"},
    "國家層級": {"hk": "國家層級", "cn": "国家层级", "ja": "国レベル", "en": "National Level"},
    "日本": {"hk": "日本", "cn": "日本", "ja": "日本", "en": "Japan"},
    "中國": {"hk": "中國", "cn": "中国", "ja": "中国", "en": "China"},
    "中華民國": {"hk": "中華民國", "cn": "中华民国", "ja": "中華民国", "en": "Republic of China"},
}

# =========================================================================
# 3. CURATED CAPITALS METADATA (308 total)
# =========================================================================

# JP 47 prefectural capitals: id -> (ja, en)  [hk = name, cn = t2s(name)]
JP_CAPITAL_META = {
    "cap_jp_pref_jp_01": ("札幌", "Sapporo"),
    "cap_jp_pref_jp_02": ("青森", "Aomori"),
    "cap_jp_pref_jp_03": ("盛岡", "Morioka"),
    "cap_jp_pref_jp_04": ("仙台", "Sendai"),
    "cap_jp_pref_jp_05": ("秋田", "Akita"),
    "cap_jp_pref_jp_06": ("山形", "Yamagata"),
    "cap_jp_pref_jp_07": ("福島", "Fukushima"),
    "cap_jp_pref_jp_08": ("水戸", "Mito"),
    "cap_jp_pref_jp_09": ("宇都宮", "Utsunomiya"),
    "cap_jp_pref_jp_10": ("前橋", "Maebashi"),
    "cap_jp_pref_jp_11": ("さいたま", "Saitama"),
    "cap_jp_pref_jp_12": ("千葉", "Chiba"),
    "cap_jp_pref_jp_13": ("新宿", "Shinjuku"),
    "cap_jp_pref_jp_14": ("横浜", "Yokohama"),
    "cap_jp_pref_jp_15": ("新潟", "Niigata"),
    "cap_jp_pref_jp_16": ("富山", "Toyama"),
    "cap_jp_pref_jp_17": ("金沢", "Kanazawa"),
    "cap_jp_pref_jp_18": ("福井", "Fukui"),
    "cap_jp_pref_jp_19": ("甲府", "Kofu"),
    "cap_jp_pref_jp_20": ("長野", "Nagano"),
    "cap_jp_pref_jp_21": ("岐阜", "Gifu"),
    "cap_jp_pref_jp_22": ("静岡", "Shizuoka"),
    "cap_jp_pref_jp_23": ("名古屋", "Nagoya"),
    "cap_jp_pref_jp_24": ("津", "Tsu"),
    "cap_jp_pref_jp_25": ("大津", "Otsu"),
    "cap_jp_pref_jp_26": ("京都", "Kyoto"),
    "cap_jp_pref_jp_27": ("大阪", "Osaka"),
    "cap_jp_pref_jp_28": ("神戸", "Kobe"),
    "cap_jp_pref_jp_29": ("奈良", "Nara"),
    "cap_jp_pref_jp_30": ("和歌山", "Wakayama"),
    "cap_jp_pref_jp_31": ("鳥取", "Tottori"),
    "cap_jp_pref_jp_32": ("松江", "Matsue"),
    "cap_jp_pref_jp_33": ("岡山", "Okayama"),
    "cap_jp_pref_jp_34": ("広島", "Hiroshima"),
    "cap_jp_pref_jp_35": ("山口", "Yamaguchi"),
    "cap_jp_pref_jp_36": ("徳島", "Tokushima"),
    "cap_jp_pref_jp_37": ("高松", "Takamatsu"),
    "cap_jp_pref_jp_38": ("松山", "Matsuyama"),
    "cap_jp_pref_jp_39": ("高知", "Kochi"),
    "cap_jp_pref_jp_40": ("福岡", "Fukuoka"),
    "cap_jp_pref_jp_41": ("佐賀", "Saga"),
    "cap_jp_pref_jp_42": ("長崎", "Nagasaki"),
    "cap_jp_pref_jp_43": ("熊本", "Kumamoto"),
    "cap_jp_pref_jp_44": ("大分", "Oita"),
    "cap_jp_pref_jp_45": ("宮崎", "Miyazaki"),
    "cap_jp_pref_jp_46": ("鹿児島", "Kagoshima"),
    "cap_jp_pref_jp_47": ("那覇", "Naha"),
}

# CN 27 provincial capitals: id -> (ja, en)  [hk = name, cn = t2s(name)]
CN_CAPITAL_META = {
    "cap_cn_prov_cn_130000": ("石家荘", "Shijiazhuang"),
    "cap_cn_prov_cn_140000": ("太原", "Taiyuan"),
    "cap_cn_prov_cn_150000": ("フフホト", "Hohhot"),
    "cap_cn_prov_cn_210000": ("瀋陽", "Shenyang"),
    "cap_cn_prov_cn_220000": ("長春", "Changchun"),
    "cap_cn_prov_cn_230000": ("ハルビン", "Harbin"),
    "cap_cn_prov_cn_320000": ("南京", "Nanjing"),
    "cap_cn_prov_cn_330000": ("杭州", "Hangzhou"),
    "cap_cn_prov_cn_340000": ("合肥", "Hefei"),
    "cap_cn_prov_cn_350000": ("福州", "Fuzhou"),
    "cap_cn_prov_cn_360000": ("南昌", "Nanchang"),
    "cap_cn_prov_cn_370000": ("済南", "Jinan"),
    "cap_cn_prov_cn_410000": ("鄭州", "Zhengzhou"),
    "cap_cn_prov_cn_420000": ("武漢", "Wuhan"),
    "cap_cn_prov_cn_430000": ("長沙", "Changsha"),
    "cap_cn_prov_cn_440000": ("広州", "Guangzhou"),
    "cap_cn_prov_cn_450000": ("南寧", "Nanning"),
    "cap_cn_prov_cn_460000": ("海口", "Haikou"),
    "cap_cn_prov_cn_510000": ("成都", "Chengdu"),
    "cap_cn_prov_cn_520000": ("貴陽", "Guiyang"),
    "cap_cn_prov_cn_530000": ("昆明", "Kunming"),
    "cap_cn_prov_cn_540000": ("ラサ", "Lhasa"),
    "cap_cn_prov_cn_610000": ("西安", "Xi'an"),
    "cap_cn_prov_cn_620000": ("蘭州", "Lanzhou"),
    "cap_cn_prov_cn_630000": ("西寧", "Xining"),
    "cap_cn_prov_cn_640000": ("銀川", "Yinchuan"),
    "cap_cn_prov_cn_650000": ("ウルムチ", "Urumqi"),
}

# ROC 1949 38 capitals: id -> (ja, en)  [hk = name, cn = t2s(name)]
ROC_CAPITAL_META = {
    "cap_roc_1949_roc_jiangsu": ("鎮江", "Zhenjiang"),
    "cap_roc_1949_roc_zhejiang": ("杭州", "Hangzhou"),
    "cap_roc_1949_roc_anhui": ("合肥", "Hefei"),
    "cap_roc_1949_roc_jiangxi": ("南昌", "Nanchang"),
    "cap_roc_1949_roc_hubei": ("武昌", "Wuchang"),
    "cap_roc_1949_roc_hunan": ("長沙", "Changsha"),
    "cap_roc_1949_roc_sichuan": ("成都", "Chengdu"),
    "cap_roc_1949_roc_xikang": ("康定", "Kangding"),
    "cap_roc_1949_roc_fujian": ("福州", "Fuzhou"),
    "cap_roc_1949_roc_taiwan": ("台北", "Taipei"),
    "cap_roc_1949_roc_guangdong": ("広州", "Guangzhou"),
    "cap_roc_1949_roc_guangxi": ("桂林", "Guilin"),
    "cap_roc_1949_roc_yunnan": ("昆明", "Kunming"),
    "cap_roc_1949_roc_guizhou": ("貴陽", "Guiyang"),
    "cap_roc_1949_roc_hebei": ("清苑", "Qingyuan"),
    "cap_roc_1949_roc_shandong": ("済南", "Jinan"),
    "cap_roc_1949_roc_henan": ("開封", "Kaifeng"),
    "cap_roc_1949_roc_shanxi": ("太原", "Taiyuan"),
    "cap_roc_1949_roc_shaanxi": ("西安", "Xi'an"),
    "cap_roc_1949_roc_gansu": ("蘭州", "Lanzhou"),
    "cap_roc_1949_roc_ningxia": ("銀川", "Yinchuan"),
    "cap_roc_1949_roc_qinghai": ("西寧", "Xining"),
    "cap_roc_1949_roc_suiyuan": ("帰綏", "Guisui"),
    "cap_roc_1949_roc_chahar": ("張垣", "Zhangyuan"),
    "cap_roc_1949_roc_rehe": ("承徳", "Chengde"),
    "cap_roc_1949_roc_liaoning": ("瀋陽", "Shenyang"),
    "cap_roc_1949_roc_andong": ("通化", "Tonghua"),
    "cap_roc_1949_roc_liaobei": ("遼源", "Liaoyuan"),
    "cap_roc_1949_roc_jilin": ("吉林", "Jilin"),
    "cap_roc_1949_roc_songjiang": ("牡丹江", "Mudanjiang"),
    "cap_roc_1949_roc_hejiang": ("佳木斯", "Jiamusi"),
    "cap_roc_1949_roc_heilongjiang": ("北安", "Bei'an"),
    "cap_roc_1949_roc_nenjiang": ("チチハル", "Qiqihar"),
    "cap_roc_1949_roc_xingan": ("ハイラル", "Hailar"),
    "cap_roc_1949_roc_xinjiang": ("迪化", "Dihua"),
    "cap_roc_1949_roc_hainan": ("海口", "Haikou"),
    "cap_roc_1949_roc_tibet": ("ラサ", "Lhasa"),
    "cap_roc_1949_roc_mongolia": ("クーロン", "Kulun"),
}

# World 196 national capitals: ISO3 -> (hk, cn, ja, en)
# hk/cn = None falls back to item.name / t2s(item.name)
WORLD_CAPITAL_META = {
    "TWN": ("臺北", "台北", "台北", "Taipei"),
    "JPN": ("東京", "东京", "東京", "Tokyo"),
    "KOR": ("首爾", "首尔", "ソウル", "Seoul"),
    "PRK": ("平壤", "平壤", "平壌", "Pyongyang"),
    "CHN": ("北京", "北京", "北京", "Beijing"),
    "MNG": ("烏蘭巴托", "乌兰巴托", "ウランバートル", "Ulaanbaatar"),
    "VNM": ("河內", "河内", "ハノイ", "Hanoi"),
    "LAO": ("萬象", "万象", "ビエンチャン", "Vientiane"),
    "KHM": ("金邊", "金边", "プノンペン", "Phnom Penh"),
    "THA": ("曼谷", "曼谷", "バンコク", "Bangkok"),
    "MMR": ("內比都", "内比都", "ネピドー", "Naypyidaw"),
    "MYS": ("吉隆坡", "吉隆坡", "クアラルンプール", "Kuala Lumpur"),
    "SGP": ("新加坡", "新加坡", "シンガポール", "Singapore"),
    "BRN": ("斯里巴加灣市", "斯里巴加湾市", "バンダルスリブガワン", "Bandar Seri Begawan"),
    "IDN": ("雅加達", "雅加达", "ジャカルタ", "Jakarta"),
    "PHL": ("馬尼拉", "马尼拉", "マニラ", "Manila"),
    "TLS": ("帝力", "帝力", "ディリ", "Dili"),
    "IND": ("新德里", "新德里", "ニューデリー", "New Delhi"),
    "PAK": ("伊斯蘭堡", "伊斯兰堡", "イスラマバード", "Islamabad"),
    "BGD": ("達卡", "达卡", "ダッカ", "Dhaka"),
    "LKA": ("科倫坡", "科伦坡", "コロンボ", "Colombo"),
    "NPL": ("加德滿都", "加德满都", "カトマンズ", "Kathmandu"),
    "BTN": ("廷布", "廷布", "ティンプー", "Thimphu"),
    "MDV": ("馬累", "马累", "マレ", "Malé"),
    "AFG": ("喀布爾", "喀布尔", "カブール", "Kabul"),
    "KAZ": ("阿斯塔納", "阿斯塔纳", "アスタナ", "Astana"),
    "UZB": ("塔什干", "塔什干", "タシュケント", "Tashkent"),
    "TKM": ("阿什哈巴德", "阿什哈巴德", "アシガバート", "Ashgabat"),
    "KGZ": ("比什凱克", "比什凯克", "ビシュケク", "Bishkek"),
    "TJK": ("杜尚別", "杜尚别", "ドゥシャンベ", "Dushanbe"),
    "IRN": ("德黑蘭", "德黑兰", "テヘラン", "Tehran"),
    "IRQ": ("巴格達", "巴格达", "バグダッド", "Baghdad"),
    "SYR": ("大馬士革", "大马士革", "ダマスカス", "Damascus"),
    "LBN": ("貝魯特", "贝鲁特", "ベイルート", "Beirut"),
    "ISR": ("耶路撒冷", "耶路撒冷", "エルサレム", "Jerusalem"),
    "PSE": ("東耶路撒冷", "东耶路撒冷", "東エルサレム", "East Jerusalem"),
    "JOR": ("安曼", "安曼", "アンマン", "Amman"),
    "SAU": ("利雅得", "利雅得", "リヤド", "Riyadh"),
    "YEM": ("薩那", "萨那", "サナア", "Sana'a"),
    "OMN": ("馬斯喀特", "马斯喀特", "マスカット", "Muscat"),
    "ARE": ("阿布扎比", "阿布扎比", "アブダビ", "Abu Dhabi"),
    "QAT": ("多哈", "多哈", "ドーハ", "Doha"),
    "BHR": ("麥納麥", "麦纳麦", "マナーマ", "Manama"),
    "KWT": ("科威特城", "科威特城", "クウェート市", "Kuwait City"),
    "TUR": ("安卡拉", "安卡拉", "アンカラ", "Ankara"),
    "CYP": ("尼科西亞", "尼科西亚", "ニコシア", "Nicosia"),
    "GEO": ("第比利斯", "第比利斯", "トビリシ", "Tbilisi"),
    "ARM": ("埃里溫", "埃里温", "エレバン", "Yerevan"),
    "AZE": ("巴庫", "巴库", "バクー", "Baku"),
    "GBR": ("倫敦", "伦敦", "ロンドン", "London"),
    "IRL": ("都柏林", "都柏林", "ダブリン", "Dublin"),
    "ISL": ("雷克雅未克", "雷克雅未克", "レイキャビク", "Reykjavík"),
    "NOR": ("奧斯陸", "奥斯陆", "オスロ", "Oslo"),
    "SWE": ("斯德哥爾摩", "斯德哥尔摩", "ストックホルム", "Stockholm"),
    "FIN": ("赫爾辛基", "赫尔辛基", "ヘルシンキ", "Helsinki"),
    "DNK": ("哥本哈根", "哥本哈根", "コペンハーゲン", "Copenhagen"),
    "EST": ("塔林", "塔林", "タリン", "Tallinn"),
    "LVA": ("里加", "里加", "リガ", "Riga"),
    "LTU": ("維爾紐斯", "维尔纽斯", "ビリニュス", "Vilnius"),
    "FRA": ("巴黎", "巴黎", "パリ", "Paris"),
    "DEU": ("柏林", "柏林", "ベルリン", "Berlin"),
    "NLD": ("阿姆斯特丹", "阿姆斯特丹", "アムステルダム", "Amsterdam"),
    "BEL": ("布魯塞爾", "布鲁塞尔", "ブリュッセル", "Brussels"),
    "LUX": ("盧森堡", "卢森堡", "ルクセンブルク", "Luxembourg"),
    "CHE": ("伯爾尼", "伯尔尼", "ベルン", "Bern"),
    "AUT": ("維也納", "维也纳", "ウィーン", "Vienna"),
    "MCO": ("摩納哥", "摩纳哥", "モナコ", "Monaco"),
    "LIE": ("瓦杜茲", "瓦杜兹", "ファドゥーツ", "Vaduz"),
    "ESP": ("馬德里", "马德里", "マドリード", "Madrid"),
    "PRT": ("里斯本", "里斯本", "リスボン", "Lisbon"),
    "AND": ("安道爾城", "安道尔城", "アンドラ・ラ・ベリャ", "Andorra la Vella"),
    "ITA": ("羅馬", "罗马", "ローマ", "Rome"),
    "VAT": ("梵蒂岡", "梵蒂冈", "バチカン", "Vatican City"),
    "SMR": ("聖馬力諾", "圣马力诺", "サンマリノ", "San Marino"),
    "MLT": ("瓦萊塔", "瓦莱塔", "バレッタ", "Valletta"),
    "GRC": ("雅典", "雅典", "アテネ", "Athens"),
    "SVN": ("盧布爾雅那", "卢布尔雅那", "リュブリャナ", "Ljubljana"),
    "HRV": ("薩格勒布", "萨格勒布", "ザグレブ", "Zagreb"),
    "BIH": ("薩拉熱窩", "萨拉热窝", "サラエボ", "Sarajevo"),
    "SRB": ("貝爾格萊德", "贝尔格莱德", "ベオグラード", "Belgrade"),
    "MNE": ("波德戈里察", "波德戈里察", "ポドゴリツァ", "Podgorica"),
    "MKD": ("斯科普里", "斯科普里", "スコピエ", "Skopje"),
    "ALB": ("地拉那", "地拉那", "ティラナ", "Tirana"),
    "POL": ("華沙", "华沙", "ワルシャワ", "Warsaw"),
    "CZE": ("布拉格", "布拉格", "プラハ", "Prague"),
    "SVK": ("布拉迪斯拉發", "布拉迪斯拉发", "ブラチスラバ", "Bratislava"),
    "HUN": ("布達佩斯", "布达佩斯", "ブダペスト", "Budapest"),
    "ROU": ("布加勒斯特", "布加勒斯特", "ブカレスト", "Bucharest"),
    "BGR": ("索非亞", "索非亚", "ソフィア", "Sofia"),
    "MDA": ("基希訥烏", "基希讷乌", "キシナウ", "Chișinău"),
    "UKR": ("基輔", "基辅", "キーウ", "Kyiv"),
    "BLR": ("明斯克", "明斯克", "ミンスク", "Minsk"),
    "RUS": ("莫斯科", "莫斯科", "モスクワ", "Moscow"),
    "EGY": ("開羅", "开罗", "カイロ", "Cairo"),
    "LBY": ("的黎波里", "的黎波里", "トリポリ", "Tripoli"),
    "TUN": ("突尼斯", "突尼斯", "チュニス", "Tunis"),
    "DZA": ("阿爾及爾", "阿尔及尔", "アルジェ", "Algiers"),
    "MAR": ("拉巴特", "拉巴特", "ラバト", "Rabat"),
    "SDN": ("喀土穆", "喀土穆", "ハルツーム", "Khartoum"),
    "MRT": ("努瓦克肖特", "努瓦克肖特", "ヌアクショット", "Nouakchott"),
    "MLI": ("巴馬科", "巴马科", "バマコ", "Bamako"),
    "NER": ("尼亞美", "尼亚美", "ニアメ", "Niamey"),
    "SEN": ("達喀爾", "达喀尔", "ダカール", "Dakar"),
    "GMB": ("班珠爾", "班珠尔", "バンジュール", "Banjul"),
    "GNB": ("比紹", "比绍", "ビサウ", "Bissau"),
    "GIN": ("科納克里", "科纳克里", "コナクリ", "Conakry"),
    "SLE": ("弗里敦", "弗里敦", "フリータウン", "Freetown"),
    "LBR": ("蒙羅維亞", "蒙罗维亚", "モンロビア", "Monrovia"),
    "CIV": ("亞穆蘇克羅", "亚穆苏克罗", "ヤムスクロ", "Yamoussoukro"),
    "BFA": ("瓦加杜古", "瓦加杜古", "ワガドゥグー", "Ouagadougou"),
    "GHA": ("阿克拉", "阿克拉", "アクラ", "Accra"),
    "TGO": ("洛美", "洛美", "ロメ", "Lomé"),
    "BEN": ("波多諾伏", "波多诺伏", "ポルトノボ", "Porto-Novo"),
    "NGA": ("阿布賈", "阿布贾", "アブジャ", "Abuja"),
    "CPV": ("普拉亞", "普拉亚", "プライア", "Praia"),
    "TCD": ("恩賈梅納", "恩贾梅纳", "ンジャメナ", "N'Djamena"),
    "CAF": ("班吉", "班吉", "バンギ", "Bangui"),
    "CMR": ("雅溫得", "雅温得", "ヤウンデ", "Yaoundé"),
    "GNQ": ("馬拉博", "马拉博", "マラボ", "Malabo"),
    "GAB": ("利伯維爾", "利伯维尔", "リーブルビル", "Libreville"),
    "COG": ("布拉柴維爾", "布拉柴维尔", "ブラザビル", "Brazzaville"),
    "COD": ("金沙薩", "金沙萨", "キンシャサ", "Kinshasa"),
    "STP": ("聖多美", "圣多美", "サントメ", "São Tomé"),
    "AGO": ("羅安達", "罗安达", "ルアンダ", "Luanda"),
    "SSD": ("朱巴", "朱巴", "ジュバ", "Juba"),
    "ERI": ("阿斯馬拉", "阿斯马拉", "アスマラ", "Asmara"),
    "ETH": ("亞的斯亞貝巴", "亚的斯亚贝巴", "アディスアベバ", "Addis Ababa"),
    "DJI": ("吉布提", "吉布提", "ジブチ", "Djibouti"),
    "SOM": ("摩加迪沙", "摩加迪沙", "モガディシュ", "Mogadishu"),
    "KEN": ("內羅畢", "内罗毕", "ナイロビ", "Nairobi"),
    "UGA": ("坎帕拉", "坎帕拉", "カンパラ", "Kampala"),
    "RWA": ("基加利", "基加利", "キガリ", "Kigali"),
    "BDI": ("基特加", "基特加", "ギテガ", "Gitega"),
    "TZA": ("多多馬", "多多马", "ドドマ", "Dodoma"),
    "ZMB": ("盧薩卡", "卢萨卡", "ルサカ", "Lusaka"),
    "MWI": ("利隆圭", "利隆圭", "リロングウェ", "Lilongwe"),
    "MOZ": ("馬普托", "马普托", "マプト", "Maputo"),
    "ZWE": ("哈拉雷", "哈拉雷", "ハラレ", "Harare"),
    "MDG": ("安塔那那利佛", "安塔那那利佛", "アンタナナリボ", "Antananarivo"),
    "COM": ("莫羅尼", "莫罗尼", "モロニ", "Moroni"),
    "MUS": ("路易港", "路易港", "ポートルイス", "Port Louis"),
    "SYC": ("維多利亞", "维多利亚", "ビクトリア", "Victoria"),
    "NAM": ("溫得和克", "温得和克", "ウィントフック", "Windhoek"),
    "BWA": ("哈博羅內", "哈博罗内", "ハボローネ", "Gaborone"),
    "ZAF": ("比勒陀利亞", "比勒陀利亚", "プレトリア", "Pretoria"),
    "LSO": ("馬塞盧", "马塞卢", "マセル", "Maseru"),
    "SWZ": ("姆巴巴內", "姆巴巴内", "ムババーネ", "Mbabane"),
    "USA": ("華盛頓特區", "华盛顿特区", "ワシントンD.C.", "Washington, D.C."),
    "CAN": ("渥太華", "渥太华", "オタワ", "Ottawa"),
    "MEX": ("墨西哥城", "墨西哥城", "メキシコシティ", "Mexico City"),
    "BLZ": ("貝爾莫潘", "贝尔莫潘", "ベルモパン", "Belmopan"),
    "GTM": ("危地馬拉城", "危地马拉城", "グアテマラシティ", "Guatemala City"),
    "HND": ("特古西加爾巴", "特古西加尔巴", "テグシガルパ", "Tegucigalpa"),
    "SLV": ("聖薩爾瓦多", "圣萨尔瓦多", "サンサルバドル", "San Salvador"),
    "NIC": ("馬那瓜", "马那瓜", "マナグア", "Managua"),
    "CRI": ("聖何塞", "圣何塞", "サンホセ", "San José"),
    "PAN": ("巴拿馬城", "巴拿马城", "パナマシティ", "Panama City"),
    "CUB": ("哈瓦那", "哈瓦那", "ハバナ", "Havana"),
    "JAM": ("金斯敦", "金斯敦", "キングストン", "Kingston"),
    "HTI": ("太子港", "太子港", "ポルトープランス", "Port-au-Prince"),
    "DOM": ("聖多明各", "圣多明各", "サントドミンゴ", "Santo Domingo"),
    "BHS": ("拿騷", "拿骚", "ナッソー", "Nassau"),
    "KNA": ("巴斯特爾", "巴斯特尔", "バセテール", "Basseterre"),
    "ATG": ("聖約翰", "圣约翰", "セントジョンズ", "Saint John's"),
    "DMA": ("羅索", "罗索", "ロゾー", "Roseau"),
    "LCA": ("卡斯特里", "卡斯特里", "カストリーズ", "Castries"),
    "VCT": ("金斯敦", "金斯敦", "キングスタウン", "Kingstown"),
    "BRB": ("布里奇敦", "布里奇敦", "ブリッジタウン", "Bridgetown"),
    "GRD": ("聖喬治", "圣乔治", "セントジョージズ", "Saint George's"),
    "TTO": ("西班牙港", "西班牙港", "ポートオブスペイン", "Port of Spain"),
    "COL": ("波哥大", "波哥大", "ボゴタ", "Bogotá"),
    "VEN": ("加拉加斯", "加拉加斯", "カラカス", "Caracas"),
    "GUY": ("喬治敦", "乔治敦", "ジョージタウン", "Georgetown"),
    "SUR": ("帕拉馬里博", "帕拉马里博", "パラマリボ", "Paramaribo"),
    "BRA": ("巴西利亞", "巴西利亚", "ブラジリア", "Brasília"),
    "ECU": ("基多", "基多", "キト", "Quito"),
    "PER": ("利馬", "利马", "リマ", "Lima"),
    "BOL": ("蘇克雷", "苏克雷", "スクレ", "Sucre"),
    "PRY": ("亞松森", "亚松森", "アスンシオン", "Asunción"),
    "URY": ("蒙得維的亞", "蒙得维的亚", "モンテビデオ", "Montevideo"),
    "ARG": ("布宜諾斯艾利斯", "布宜诺斯艾利斯", "ブエノスアイレス", "Buenos Aires"),
    "CHL": ("聖地亞哥", "圣地亚哥", "サンティアゴ", "Santiago"),
    "AUS": ("坎培拉", "堪培拉", "キャンベラ", "Canberra"),
    "NZL": ("威靈頓", "惠灵顿", "ウェリントン", "Wellington"),
    "PNG": ("莫爾茲比港", "莫尔兹比港", "ポートモレスビー", "Port Moresby"),
    "FJI": ("蘇瓦", "苏瓦", "スバ", "Suva"),
    "SLB": ("霍尼亞拉", "霍尼亚拉", "ホニアラ", "Honiara"),
    "VUT": ("維拉港", "维拉港", "ポートビラ", "Port Vila"),
    "WSM": ("阿皮亞", "阿皮亚", "アピア", "Apia"),
    "TON": ("努庫阿洛法", "努库阿洛法", "ヌクアロファ", "Nuku'alofa"),
    "KIR": ("塔拉瓦", "塔拉瓦", "タラワ", "Tarawa"),
    "FSM": ("帕利基爾", "帕利基尔", "パリキール", "Palikir"),
    "MHL": ("馬朱羅", "马朱罗", "マジュロ", "Majuro"),
    "PLW": ("恩吉魯穆德", "梅莱凯奥克", "マルキョク", "Ngerulmud"),
    "NRU": ("亞倫", "亚伦", "ヤレン", "Yaren"),
    "TUV": ("富納富提", "富纳富提", "フナフティ", "Funafuti"),
}

# =========================================================================
# 4. CURATED LANDMARKS METADATA (166 total) -> (hk, cn, ja, en)
# =========================================================================
LANDMARK_META = {
    # --- ROC 1949 (36) ---
    "lm_roc_zhongshan_mausoleum": ("中山陵", "中山陵", "中山陵", "Sun Yat-sen Mausoleum"),
    "lm_roc_the_bund": ("外灘", "外滩", "外灘", "The Bund"),
    "lm_roc_west_lake": ("西湖", "西湖", "西湖", "West Lake"),
    "lm_roc_huangshan": ("黃山", "黄山", "黄山", "Mount Huang"),
    "lm_roc_lushan": ("廬山", "庐山", "廬山", "Mount Lu"),
    "lm_roc_yellow_crane_tower": ("黃鶴樓", "黄鹤楼", "黄鶴楼", "Yellow Crane Tower"),
    "lm_roc_yueyang_tower": ("岳陽樓", "岳阳楼", "岳陽楼", "Yueyang Tower"),
    "lm_roc_dujiangyan": ("都江堰", "都江堰", "都江堰", "Dujiangyan"),
    "lm_roc_chaotianmen": ("朝天門", "朝天门", "朝天門", "Chaotianmen"),
    "lm_roc_gulangyu": ("鼓浪嶼", "鼓浪屿", "コロンス島", "Gulangyu"),
    "lm_roc_yushan": ("玉山", "玉山", "玉山", "Mount Jade"),
    "lm_roc_baiyun_mountain": ("白雲山", "白云山", "白雲山", "Baiyun Mountain"),
    "lm_roc_guilin_karst": ("桂林山水", "桂林山水", "桂林の山水", "Guilin Karst"),
    "lm_roc_stone_forest": ("石林", "石林", "雲南石林", "Stone Forest"),
    "lm_roc_huangguoshu": ("黃果樹瀑布", "黄果树瀑布", "黄果樹の滝", "Huangguoshu Waterfall"),
    "lm_roc_tianya_haijiao": ("天涯海角", "天涯海角", "天涯海角", "Tianya Haijiao"),
    "lm_roc_forbidden_city": ("故宮（紫禁城）", "故宫（紫禁城）", "故宮（紫禁城）", "Forbidden City"),
    "lm_roc_badaling": ("八達嶺長城", "八达岭长城", "八達嶺長城", "Badaling Great Wall"),
    "lm_roc_taishan": ("泰山", "泰山", "泰山", "Mount Tai"),
    "lm_roc_longmen_grottoes": ("龍門石窟", "龙门石窟", "龍門石窟", "Longmen Grottoes"),
    "lm_roc_yungang_grottoes": ("雲岡石窟", "云冈石窟", "雲崗石窟", "Yungang Grottoes"),
    "lm_roc_giant_wild_goose_pagoda": ("大雁塔", "大雁塔", "大雁塔", "Giant Wild Goose Pagoda"),
    "lm_roc_mogao_caves": ("莫高窟", "莫高窟", "莫高窟", "Mogao Caves"),
    "lm_roc_chengde_resort": ("承德避暑山莊", "承德避暑山庄", "承徳避暑山荘", "Chengde Mountain Resort"),
    "lm_roc_zhaojun_tomb": ("昭君墓", "昭君墓", "昭君墓", "Zhaojun Tomb"),
    "lm_roc_xixia_tombs": ("西夏王陵", "西夏王陵", "西夏王陵", "Western Xia Mausoleums"),
    "lm_roc_gandan_monastery": ("甘丹寺", "甘丹寺", "ガンダン寺", "Gandan Monastery"),
    "lm_roc_mukden_palace": ("瀋陽故宮", "沈阳故宫", "瀋陽故宮", "Mukden Palace"),
    "lm_roc_changbai_tianchi": ("長白山天池", "长白山天池", "長白山天池", "Heaven Lake Changbai"),
    "lm_roc_st_sophia_harbin": ("聖索菲亞教堂", "圣索菲亚教堂", "聖ソフィア大聖堂", "Saint Sophia Cathedral"),
    "lm_roc_lushunkou": ("旅順口", "旅顺口", "旅順口", "Port Arthur"),
    "lm_roc_potala_palace": ("布達拉宮", "布达拉宫", "ポタラ宮", "Potala Palace"),
    "lm_roc_everest": ("珠穆朗瑪峰", "珠穆朗玛峰", "エベレスト", "Mount Everest"),
    "lm_roc_qinghai_lake": ("青海湖", "青海湖", "青海湖", "Qinghai Lake"),
    "lm_roc_tianshan_tianchi": ("天山天池", "天山天池", "天山天池", "Heavenly Lake of Tianshan"),
    "lm_roc_gongga_mountain": ("貢嘎山", "贡嘎山", "ミニヤコンカ", "Mount Gongga"),

    # --- Japan 40 landmarks ---
    "lm_jp_sapporo_clock_tower": ("札幌時計台", "札幌钟楼", "札幌市時計台", "Sapporo Clock Tower"),
    "lm_jp_mount_hakodate": ("函館山", "函馆山", "函館山", "Mount Hakodate"),
    "lm_jp_shiretoko": ("知床半島", "知床半岛", "知床半島", "Shiretoko Peninsula"),
    "lm_jp_matsushima": ("松島", "松岛", "松島", "Matsushima"),
    "lm_jp_chusonji": ("中尊寺金色堂", "中尊寺金色堂", "中尊寺金色堂", "Chuson-ji Konjikido"),
    "lm_jp_hirosaki_castle": ("弘前城", "弘前城", "弘前城", "Hirosaki Castle"),
    "lm_jp_zao_snow_monsters": ("藏王樹冰", "藏王树冰", "蔵王の樹氷", "Zao Snow Monsters"),
    "lm_jp_tokyo_tower": ("東京鐵塔", "东京铁塔", "東京タワー", "Tokyo Tower"),
    "lm_jp_tokyo_skytree": ("東京晴空塔", "东京晴空塔", "東京スカイツリー", "Tokyo Skytree"),
    "lm_jp_sensoji": ("淺草寺", "浅草寺", "浅草寺", "Senso-ji"),
    "lm_jp_meiji_shrine": ("明治神宮", "明治神宫", "明治神宮", "Meiji Shrine"),
    "lm_jp_kamakura_daibutsu": ("鎌倉大佛", "镰仓大佛", "鎌倉大仏", "Great Buddha of Kamakura"),
    "lm_jp_nikko_toshogu": ("日光東照宮", "日光东照宫", "日光東照宮", "Nikko Toshogu"),
    "lm_jp_kusatsu_onsen": ("草津溫泉", "草津温泉", "草津温泉", "Kusatsu Onsen"),
    "lm_jp_fuji": ("富士山", "富士山", "富士山", "Mount Fuji"),
    "lm_jp_shirakawago": ("白川鄉合掌村", "白川乡合掌村", "白川郷合掌造り集落", "Shirakawa-go"),
    "lm_jp_nagoya_castle": ("名古屋城", "名古屋城", "名古屋城", "Nagoya Castle"),
    "lm_jp_kenrokuen": ("兼六園", "兼六园", "兼六園", "Kenroku-en"),
    "lm_jp_tateyama_kurobe": ("立山黑部", "立山黑部", "立山黒部アルペンルート", "Tateyama Kurobe"),
    "lm_jp_matsumoto_castle": ("松本城", "松本城", "松本城", "Matsumoto Castle"),
    "lm_jp_kiyomizu_dera": ("清水寺", "清水寺", "清水寺", "Kiyomizu-dera"),
    "lm_jp_kinkakuji": ("金閣寺", "金阁寺", "金閣寺", "Kinkaku-ji"),
    "lm_jp_fushimi_inari": ("伏見稻荷大社", "伏见稻荷大社", "伏見稲荷大社", "Fushimi Inari Taisha"),
    "lm_jp_osaka_castle": ("大阪城", "大阪城", "大阪城", "Osaka Castle"),
    "lm_jp_todaiji": ("東大寺", "东大寺", "東大寺", "Todai-ji"),
    "lm_jp_himeji_castle": ("姬路城", "姬路城", "姫路城", "Himeji Castle"),
    "lm_jp_lake_biwa": ("琵琶湖", "琵琶湖", "琵琶湖", "Lake Biwa"),
    "lm_jp_itsukushima_shrine": ("嚴島神社", "严岛神社", "厳島神社", "Itsukushima Shrine"),
    "lm_jp_atomic_bomb_dome": ("原爆圓頂館", "原爆圆顶馆", "原爆ドーム", "Atomic Bomb Dome"),
    "lm_jp_tottori_sand_dunes": ("鳥取砂丘", "鸟取砂丘", "鳥取砂丘", "Tottori Sand Dunes"),
    "lm_jp_izumo_taisha": ("出雲大社", "出云大社", "出雲大社", "Izumo Taisha"),
    "lm_jp_dogo_onsen": ("道後溫泉", "道后温泉", "道後温泉", "Dogo Onsen"),
    "lm_jp_kotohiragu": ("金刀比羅宮", "金刀比罗宫", "金刀比羅宮", "Kotohira-gu"),
    "lm_jp_naruto_whirlpools": ("鳴門漩渦", "鸣门漩涡", "鳴門の渦潮", "Naruto Whirlpools"),
    "lm_jp_kumamoto_castle": ("熊本城", "熊本城", "熊本城", "Kumamoto Castle"),
    "lm_jp_mount_aso": ("阿蘇山", "阿苏山", "阿蘇山", "Mount Aso"),
    "lm_jp_sakurajima": ("櫻島", "樱岛", "桜島", "Sakurajima"),
    "lm_jp_yakushima": ("屋久島", "屋久岛", "屋久島", "Yakushima"),
    "lm_jp_dazaifu_tenmangu": ("太宰府天滿宮", "太宰府天满宫", "太宰府天満宮", "Dazaifu Tenmangu"),
    "lm_jp_shuri_castle": ("首里城", "首里城", "首里城", "Shuri Castle"),

    # --- China 44 landmarks ---
    "lm_cn_forbidden_city": ("故宮", "故宫", "故宮", "Forbidden City"),
    "lm_cn_badaling": ("八達嶺長城", "八达岭长城", "八達嶺長城", "Badaling Great Wall"),
    "lm_cn_birds_nest": ("鳥巢", "鸟巢", "鳥の巣（国家体育場）", "Bird's Nest"),
    "lm_cn_chengde_resort": ("承德避暑山莊", "承德避暑山庄", "承徳避暑山荘", "Chengde Mountain Resort"),
    "lm_cn_yungang_grottoes": ("雲岡石窟", "云冈石窟", "雲崗石窟", "Yungang Grottoes"),
    "lm_cn_pingyao": ("平遙古城", "平遥古城", "平遥古城", "Pingyao Ancient City"),
    "lm_cn_hulunbuir": ("呼倫貝爾大草原", "呼伦贝尔大草原", "フルンボイル大草原", "Hulunbuir Grassland"),
    "lm_cn_shenyang_palace": ("瀋陽故宮", "沈阳故宫", "瀋陽故宮", "Mukden Palace"),
    "lm_cn_changbai_tianchi": ("長白山天池", "长白山天池", "長白山天池", "Heaven Lake Changbai"),
    "lm_cn_st_sophia_harbin": ("哈爾濱聖索菲亞教堂", "哈尔滨圣索菲亚教堂", "ハルビン聖ソフィア大聖堂", "Saint Sophia Cathedral Harbin"),
    "lm_cn_the_bund": ("外灘", "外滩", "外灘", "The Bund"),
    "lm_cn_oriental_pearl": ("東方明珠塔", "东方明珠塔", "東方明珠電視塔", "Oriental Pearl Tower"),
    "lm_cn_shanghai_tower": ("上海中心大廈", "上海中心大厦", "上海タワー", "Shanghai Tower"),
    "lm_cn_west_lake": ("西湖", "西湖", "西湖", "West Lake"),
    "lm_cn_humble_administrators_garden": ("拙政園", "拙政园", "拙政園", "Humble Administrator's Garden"),
    "lm_cn_zhongshan_mausoleum": ("南京中山陵", "南京中山陵", "南京中山陵", "Sun Yat-sen Mausoleum"),
    "lm_cn_huangshan": ("黃山", "黄山", "黄山", "Mount Huang"),
    "lm_cn_taishan": ("泰山", "泰山", "泰山", "Mount Tai"),
    "lm_cn_lushan": ("廬山", "庐山", "廬山", "Mount Lu"),
    "lm_cn_gulangyu": ("鼓浪嶼", "鼓浪屿", "コロンス島", "Gulangyu"),
    "lm_cn_yellow_crane_tower": ("黃鶴樓", "黄鹤楼", "黄鶴楼", "Yellow Crane Tower"),
    "lm_cn_three_gorges_dam": ("三峽大壩", "三峡大坝", "三峡ダム", "Three Gorges Dam"),
    "lm_cn_zhangjiajie": ("張家界", "张家界", "張家界", "Zhangjiajie"),
    "lm_cn_yueyang_tower": ("岳陽樓", "岳阳楼", "岳陽楼", "Yueyang Tower"),
    "lm_cn_longmen_grottoes": ("龍門石窟", "龙门石窟", "龍門石窟", "Longmen Grottoes"),
    "lm_cn_shaolin_temple": ("少林寺", "少林寺", "少林寺", "Shaolin Temple"),
    "lm_cn_canton_tower": ("廣州塔", "广州塔", "広州タワー", "Canton Tower"),
    "lm_cn_hzmb": ("港珠澳大橋", "港珠澳大桥", "港珠澳大橋", "Hong Kong-Zhuhai-Macau Bridge"),
    "lm_cn_victoria_harbour": ("維多利亞港", "维多利亚港", "ビクトリア・ハーバー", "Victoria Harbour"),
    "lm_cn_ruins_of_st_paul": ("大三巴牌坊", "大三巴牌坊", "聖ポール天主堂跡", "Ruins of Saint Paul's"),
    "lm_cn_guilin_lijiang": ("桂林漓江", "桂林漓江", "桂林・漓江", "Li River"),
    "lm_cn_tianya_haijiao": ("三亞天涯海角", "三亚天涯海角", "三亜・天涯海角", "Tianya Haijiao"),
    "lm_cn_hongyadong": ("洪崖洞", "洪崖洞", "洪崖洞", "Hongyadong"),
    "lm_cn_jiuzhaigou": ("九寨溝", "九寨沟", "九寨溝", "Jiuzhaigou"),
    "lm_cn_leshan_giant_buddha": ("樂山大佛", "乐山大佛", "楽山大仏", "Leshan Giant Buddha"),
    "lm_cn_huangguoshu": ("黃果樹瀑布", "黄果树瀑布", "黄果樹の滝", "Huangguoshu Waterfall"),
    "lm_cn_lijiang_old_town": ("麗江古城", "丽江古城", "麗江古城", "Old Town of Lijiang"),
    "lm_cn_potala_palace": ("布達拉宮", "布达拉宫", "ポタラ宮", "Potala Palace"),
    "lm_cn_everest": ("珠穆朗瑪峰", "珠穆朗玛峰", "エベレスト", "Mount Everest"),
    "lm_cn_terracotta_army": ("兵馬俑", "兵马俑", "兵馬俑", "Terracotta Army"),
    "lm_cn_giant_wild_goose_pagoda": ("大雁塔", "大雁塔", "大雁塔", "Giant Wild Goose Pagoda"),
    "lm_cn_mogao_caves": ("敦煌莫高窟", "敦煌莫高窟", "敦煌莫高窟", "Mogao Caves"),
    "lm_cn_qinghai_lake": ("青海湖", "青海湖", "青海湖", "Qinghai Lake"),
    "lm_cn_tianshan_tianchi": ("天山天池", "天山天池", "天山天池", "Heavenly Lake of Tianshan"),

    # --- World 46 landmarks ---
    "lm_world_eiffel_tower": ("艾菲爾鐵塔", "埃菲尔铁塔", "エッフェル塔", "Eiffel Tower"),
    "lm_world_louvre": ("羅浮宮", "卢浮宫", "ルーヴル美術館", "Louvre Museum"),
    "lm_world_mont_saint_michel": ("聖米歇爾山", "圣米歇尔山", "モン・サン＝ミシェル", "Mont-Saint-Michel"),
    "lm_world_big_ben": ("大笨鐘", "大本钟", "ビッグ・ベン", "Big Ben"),
    "lm_world_stonehenge": ("巨石陣", "巨石阵", "ストーンヘンジ", "Stonehenge"),
    "lm_world_colosseum": ("羅馬鬥獸場", "罗马斗兽场", "コロッセオ", "Colosseum"),
    "lm_world_leaning_tower_of_pisa": ("比薩斜塔", "比萨斜塔", "ピサの斜塔", "Leaning Tower of Pisa"),
    "lm_world_st_peters_basilica": ("聖伯多祿大殿", "圣彼得大教堂", "サン・ピエトロ大聖堂", "St. Peter's Basilica"),
    "lm_world_sagrada_familia": ("聖家堂", "圣家堂", "サグラダ・ファミリア", "Sagrada Família"),
    "lm_world_parthenon": ("帕德嫩神殿", "帕特农神庙", "パルテノン神殿", "Parthenon"),
    "lm_world_neuschwanstein": ("新天鵝堡", "新天鹅堡", "ノイシュヴァンシュタイン城", "Neuschwanstein Castle"),
    "lm_world_brandenburg_gate": ("勃蘭登堡門", "勃兰登堡门", "ブランデンブルク門", "Brandenburg Gate"),
    "lm_world_st_basils_cathedral": ("聖瓦西里大教堂", "圣瓦西里大教堂", "聖ワシリイ大聖堂", "Saint Basil's Cathedral"),
    "lm_world_matterhorn": ("馬特洪峰", "马特洪峰", "マッターホルン", "Matterhorn"),
    "lm_world_hagia_sophia": ("聖索菲亞大教堂", "圣索菲亚大教堂", "アヤソフィア", "Hagia Sophia"),
    "lm_world_taj_mahal": ("泰姬陵", "泰姬陵", "タージ・マハル", "Taj Mahal"),
    "lm_world_angkor_wat": ("吳哥窟", "吴哥窟", "アンコール・ワット", "Angkor Wat"),
    "lm_world_petra": ("佩特拉古城", "佩特拉古城", "ペトラ", "Petra"),
    "lm_world_burj_khalifa": ("哈利法塔", "哈利法塔", "ブルジュ・ハリファ", "Burj Khalifa"),
    "lm_world_merlion_park": ("魚尾獅公園", "鱼尾狮公园", "マーライオン公園", "Merlion Park"),
    "lm_world_petronas_towers": ("雙峰塔", "双峰塔", "ペトロナスツインタワー", "Petronas Towers"),
    "lm_world_borobudur": ("婆羅浮屠", "婆罗浮屠", "ボロブドゥール", "Borobudur"),
    "lm_world_halong_bay": ("下龍灣", "下龙湾", "ハロン湾", "Ha Long Bay"),
    "lm_world_gyeongbokgung": ("景福宮", "景福宫", "景福宮", "Gyeongbokgung Palace"),
    "lm_world_mount_fuji": ("富士山", "富士山", "富士山", "Mount Fuji"),
    "lm_world_great_wall": ("萬里長城", "万里长城", "万里の長城", "Great Wall of China"),
    "lm_world_taipei_101": ("台北101", "台北101", "台北101", "Taipei 101"),
    "lm_world_giza_pyramids": ("吉薩金字塔", "吉萨金字塔", "ギザのピラミッド", "Great Pyramid of Giza"),
    "lm_world_victoria_falls": ("維多利亞瀑布", "维多利亚瀑布", "ヴィクトリアの滝", "Victoria Falls"),
    "lm_world_kilimanjaro": ("乞力馬扎羅山", "乞力马扎罗山", "キリマンジャロ", "Mount Kilimanjaro"),
    "lm_world_table_mountain": ("桌山", "桌山", "テーブルマウンテン", "Table Mountain"),
    "lm_world_statue_of_liberty": ("自由女神像", "自由女神像", "自由の女神像", "Statue of Liberty"),
    "lm_world_golden_gate_bridge": ("金門大橋", "金门大桥", "ゴールデン・ゲート・ブリッジ", "Golden Gate Bridge"),
    "lm_world_grand_canyon": ("大峽谷", "大峡谷", "グランド・キャニオン", "Grand Canyon"),
    "lm_world_yellowstone": ("黃石國家公園", "黄石国家公园", "イエローストーン国立公園", "Yellowstone National Park"),
    "lm_world_niagara_falls": ("尼亞加拉瀑布", "尼亚加拉瀑布", "ナイアガラの滝", "Niagara Falls"),
    "lm_world_chichen_itza": ("奇琴伊察", "奇琴伊察", "チチェン・イッツァ", "Chichén Itzá"),
    "lm_world_machu_picchu": ("馬丘比丘", "马丘比丘", "マチュ・ピチュ", "Machu Picchu"),
    "lm_world_christ_the_redeemer": ("里約基督像", "里约基督像", "コルコバードのキリスト像", "Christ the Redeemer"),
    "lm_world_iguazu_falls": ("伊瓜蘇瀑布", "伊瓜苏瀑布", "イグアスの滝", "Iguazu Falls"),
    "lm_world_moai": ("復活節島摩艾石像", "复活节岛摩艾石像", "イースター島のモアイ像", "Moai Statues"),
    "lm_world_salar_de_uyuni": ("烏尤尼鹽沼", "乌尤尼盐沼", "ウユニ塩湖", "Salar de Uyuni"),
    "lm_world_sydney_opera_house": ("悉尼歌劇院", "悉尼歌剧院", "シドニー・オペラハウス", "Sydney Opera House"),
    "lm_world_uluru": ("烏魯魯", "乌鲁鲁", "ウルル", "Uluru"),
    "lm_world_great_barrier_reef": ("大堡礁", "大堡礁", "グレート・バリア・リーフ", "Great Barrier Reef"),
    "lm_world_milford_sound": ("米爾福德峽灣", "米尔福德峡湾", "ミルフォード・サウンド", "Milford Sound"),
}

# =========================================================================
# 5. TRADITIONAL CHINESE -> JAPANESE SHINJITAI MAP (NEVER CONFLATING 埼 / 崎)
# =========================================================================
T2JA_MAP = {
    "臺": "台", "灣": "湾", "縣": "県", "區": "区", "鄉": "郷", "國": "国",
    "廣": "広", "澤": "沢", "濱": "浜", "櫻": "桜", "榮": "栄", "驛": "駅",
    "繩": "縄", "兒": "児", "德": "徳", "靜": "静", "關": "関", "豐": "豊",
    "萬": "万", "黑": "黒", "溪": "渓", "鹽": "塩", "鐵": "鉄", "觀": "観",
    "龜": "亀", "壽": "寿", "寶": "宝", "恆": "恒", "邊": "辺", "莊": "荘",
    "濟": "済", "滿": "満", "藏": "蔵", "淺": "浅", "佛": "仏", "嚴": "厳",
    "姬": "姫", "霸": "覇", "戶": "戸", "橫": "横", "稻": "稲", "圓": "円",
    "瀧": "滝", "藥": "薬", "亞": "亜", "歐": "欧", "廳": "庁", "會": "会",
    "學": "学", "體": "体", "圖": "図", "畫": "画", "點": "点", "號": "号",
    "實": "実", "對": "対", "當": "当", "條": "条", "氣": "気", "樂": "楽",
    "壓": "圧", "營": "営", "獨": "独", "衛": "衛", "處": "処", "賣": "売",
    "讀": "読", "譯": "訳", "轉": "転", "輕": "軽", "醫": "医", "舊": "旧",
    "歸": "帰", "雙": "双", "雜": "雑", "單": "単", "圍": "囲", "團": "団",
    "壞": "壊", "壯": "壮", "奧": "奥", "寫": "写", "寬": "寛", "專": "専",
    "將": "将", "屬": "属", "嶽": "岳", "峽": "峡", "巢": "巣", "帶": "帯",
    "廢": "廃", "彌": "弥", "彈": "弾", "徑": "径", "從": "従", "應": "応",
    "懷": "懐", "戰": "戦", "擴": "拡", "擔": "担", "據": "拠", "斷": "断",
    "來": "来", "檢": "検", "權": "権", "歡": "歓", "步": "歩", "殘": "残",
    "沒": "没", "淨": "浄", "溫": "温", "濕": "湿", "爭": "争", "狀": "状",
    "獸": "獣", "疊": "畳", "發": "発", "盡": "尽", "眞": "真", "禮": "礼",
    "稱": "称", "穗": "穂", "穩": "穏", "經": "経", "繪": "絵", "繼": "継",
    "續": "続", "總": "総", "纖": "繊", "聲": "声", "聽": "聴", "肅": "粛",
    "腦": "脳", "臟": "臓", "與": "与", "藝": "芸", "虛": "虚", "蟲": "虫",
    "螢": "蛍", "裝": "装", "覽": "覧", "觸": "触", "譽": "誉", "變": "変",
    "讓": "譲", "贊": "賛", "賴": "頼", "辭": "辞", "遞": "逓", "遲": "遅",
    "鄰": "隣", "釋": "釈", "鑛": "鉱", "錢": "銭", "錄": "録", "鑄": "鋳",
    "險": "険", "隨": "随", "隱": "隠", "雞": "鶏", "靈": "霊", "響": "響",
    "顯": "顕", "類": "類", "餘": "余", "驅": "駆", "驗": "験", "騷": "騒",
    "髮": "髪", "鬥": "闘", "麥": "麦", "黨": "党", "齊": "斉", "齋": "斎",
    "齒": "歯", "齡": "齢", "龍": "竜", "黃": "黄", "肅": "粛", "兩": "両",
    "並": "並", "價": "価", "傳": "伝", "佛": "仏", "假": "仮", "儉": "倹",
    "兒": "児", "剩": "剰", "劍": "剣", "勸": "勧", "勞": "労", "勵": "励",
    "區": "区", "參": "参", "敘": "叙", "臺": "台", "號": "号", "圖": "図",
    "圍": "囲", "園": "園", "壓": "圧", "壘": "塁", "壇": "壇", "壞": "壊",
    "壯": "壮", "聲": "声", "壹": "壱", "賣": "売", "處": "処", "夢": "夢",
    "奧": "奥", "獎": "奨", "學": "学", "寶": "宝", "實": "実", "寫": "写",
    "寬": "寛", "壽": "寿", "將": "将", "專": "専", "對": "対", "屆": "届",
    "屬": "属", "嶽": "岳", "峽": "峡", "巖": "岩", "巢": "巣", "卷": "巻",
    "帶": "帯", "廣": "広", "廳": "庁", "廢": "廃", "彌": "弥", "彎": "湾",
    "歸": "帰", "徑": "径", "從": "従", "德": "徳", "恆": "恒", "惠": "恵",
    "惡": "悪", "惱": "悩", "慘": "惨", "應": "応", "懷": "懐", "戀": "恋",
    "戰": "戦", "戲": "戯", "戶": "戸", "拂": "払", "擇": "択", "擔": "担",
    "據": "拠", "舉": "挙", "擴": "拡", "攝": "摂", "敘": "叙", "數": "数",
    "斷": "断", "會": "会", "條": "条", "來": "来", "棧": "桟", "榮": "栄",
    "構": "構", "樂": "楽", "樓": "楼", "標": "標", "樞": "枢", "樣": "様",
    "橫": "横", "櫻": "桜", "檢": "検", "權": "権", "歐": "欧", "歡": "歓",
    "步": "歩", "歸": "帰", "殘": "残", "殼": "殻", "氣": "気", "沒": "没",
    "淨": "浄", "淺": "浅", "淵": "渕", "溫": "温", "港": "港", "滿": "満",
    "溪": "渓", "滯": "滞", "漢": "漢", "漲": "漲", "漆": "漆", "演": "演",
    "澤": "沢", "濱": "浜", "濟": "済", "濕": "湿", "瀧": "滝", "瀨": "瀬",
    "灣": "湾", "燈": "灯", "燒": "焼", "營": "営", "爐": "炉", "爭": "争",
    "爲": "為", "爾": "爾", "狀": "状", "獨": "独", "狹": "狭", "獵": "猟",
    "獻": "献", "獸": "獣", "瑤": "瑤", "瓣": "弁", "畫": "画", "當": "当",
    "疊": "畳", "發": "発", "盡": "尽", "眞": "真", "碎": "砕", "禮": "礼",
    "禪": "禅", "稱": "称", "稻": "稲", "穗": "穂", "穩": "穏", "竊": "窃",
    "競": "競", "粹": "粋", "經": "経", "綠": "緑", "維": "維", "縣": "県",
    "縱": "縦", "總": "総", "繁": "繁", "織": "織", "繪": "絵", "繼": "継",
    "續": "続", "纖": "繊", "罐": "缶", "羅": "羅", "聰": "聡", "聲": "声",
    "聽": "聴", "肅": "粛", "腦": "脳", "膽": "胆", "臟": "臓", "與": "与",
    "舊": "旧", "藝": "芸", "萬": "万", "藥": "薬", "藏": "蔵", "虛": "虚",
    "蟲": "虫", "螢": "蛍", "衛": "衛", "裝": "装", "覽": "覧", "觀": "観",
    "觸": "触", "計": "計", "譯": "訳", "譽": "誉", "讀": "読", "變": "変",
    "讓": "譲", "豐": "豊", "贊": "賛", "賣": "売", "賴": "頼", "轉": "転",
    "輕": "軽", "辭": "辞", "邊": "辺", "遞": "逓", "遲": "遅", "遼": "遼",
    "鄉": "郷", "鄰": "隣", "醉": "酔", "釋": "釈", "鐵": "鉄", "鑛": "鉱",
    "錢": "銭", "錄": "録", "鎮": "鎮", "鑄": "鋳", "關": "関", "險": "険",
    "隨": "随", "隱": "隠", "雙": "双", "雜": "雑", "雞": "鶏", "靈": "霊",
    "靜": "静", "顯": "顕", "餘": "余", "驛": "駅", "驅": "駆", "驗": "験",
    "騷": "騒", "體": "体", "髮": "髪", "鬥": "闘", "鹽": "塩", "麥": "麦",
    "黃": "黄", "點": "点", "黨": "党", "齊": "斉", "齋": "斎", "齒": "歯",
    "齡": "齢", "龍": "竜", "龜": "亀",
}
# Remove identity mappings and guarantee 埼/崎 are never touched
T2JA_MAP = {k: v for k, v in T2JA_MAP.items() if k != v and k not in ("埼", "崎") and v not in ("埼", "崎")}

# Unambiguous S2T overrides for runtime s2tPairs (plus unambiguous reverses from OpenCC)
S2T_AMBIGUOUS_SKIP = set(
    "后发面干云余准斗钟郁于台冲里只制着谷覆借复并历板表松游系涂范划历"
    "征症脏致叶据折才采曲松卷刮蒙沈"
)
# Explicit S2T pairs that MUST be present (matching world-countries-pack / cn-prov / roc-1949 needs)
S2T_MUST_INCLUDE = {
    "台": "臺",
    "国": "國",
    "亚": "亞",
    "尔": "爾",
    "湾": "灣",
    "兰": "蘭",
    "马": "馬",
    "萨": "薩",
    "苏": "蘇",
    "罗": "羅",
    "卢": "盧",
    "纳": "納",
    "维": "維",
    "麦": "麥",
    "乌": "烏",
    "约": "約",
    "达": "達",
    "圣": "聖",
    "岛": "島",
    "刚": "剛",
    "几": "幾",
    "内": "內",
    "赞": "贊",
    "兹": "茲",
    "别": "別",
    "挝": "撾",
    "莱": "萊",
    "东": "東",
    "韩": "韓",
    "鲜": "鮮",
    "华": "華",
    "联": "聯",
    "义": "義",
    "奥": "奧",
    "爱": "愛",
    "叙": "敘",
    "门": "門",
    "图": "圖",
    "鲁": "魯",
    "贝": "貝",
    "宁": "寧",
    "买": "買",
    "伦": "倫",
    "缅": "緬",
    "宾": "賓",
    "济": "濟",
    "汤": "湯",
    "库": "庫",
    "乔": "喬",
    "赛": "賽",
    "腊": "臘",
    "时": "時",
    "冈": "岡",
    "诺": "諾",
    "脱": "脫",
    "顿": "頓",
    "狮": "獅",
    "韦": "韋",
    "赖": "賴",
    "盖": "蓋",
    "纽": "紐",
    "绍": "紹",
    "与": "與",
    "众": "眾",
    "坚": "堅",
    "颠": "顛",
    "长": "長",
    "万": "萬",
    "劳": "勞",
    "启": "啟",
    "宝": "寶",
    "锡": "錫",
    "欧": "歐",
    "玛": "瑪",
    "泽": "澤",
    "汉": "漢",
    "县": "縣",
    "区": "區",
    "镇": "鎮",
    "乡": "鄉",
    "广": "廣",
    "庆": "慶",
    "丰": "豐",
    "乐": "樂",
    "阳": "陽",
    "阴": "陰",
    "会": "會",
    "卫": "衛",
    "带": "帶",
    "开": "開",
    "强": "強",
    "归": "歸",
    "战": "戰",
    "数": "數",
    "无": "無",
    "旧": "舊",
    "显": "顯",
    "机": "機",
    "条": "條",
    "来": "來",
    "极": "極",
    "构": "構",
    "标": "標",
    "树": "樹",
    "桥": "橋",
    "欢": "歡",
    "气": "氣",
    "洁": "潔",
    "浅": "淺",
    "温": "溫",
    "满": "滿",
    "滨": "濱",
    "滩": "灘",
    "点": "點",
    "热": "熱",
    "犹": "猶",
    "环": "環",
    "现": "現",
    "电": "電",
    "画": "畫",
    "盐": "鹽",
    "矿": "礦",
    "码": "碼",
    "确": "確",
    "礼": "禮",
    "离": "離",
    "种": "種",
    "积": "積",
    "称": "稱",
    "稳": "穩",
    "穷": "窮",
    "简": "簡",
    "类": "類",
    "紧": "緊",
    "纪": "紀",
    "纯": "純",
    "线": "線",
    "组": "組",
    "细": "細",
    "织": "織",
    "终": "終",
    "经": "經",
    "结": "結",
    "绘": "繪",
    "绝": "絕",
    "丝": "絲",
    "继": "繼",
    "综": "綜",
    "编": "編",
    "缘": "緣",
    "网": "網",
    "胜": "勝",
    "脑": "腦",
    "舰": "艦",
    "艰": "艱",
    "艺": "藝",
    "节": "節",
    "芦": "蘆",
    "苍": "蒼",
    "荣": "榮",
    "莲": "蓮",
    "获": "獲",
    "虽": "雖",
    "蛮": "蠻",
    "装": "裝",
    "见": "見",
    "观": "觀",
    "规": "規",
    "视": "視",
    "览": "覽",
    "觉": "覺",
    "计": "計",
    "认": "認",
    "议": "議",
    "记": "記",
    "论": "論",
    "设": "設",
    "证": "證",
    "识": "識",
    "译": "譯",
    "试": "試",
    "诚": "誠",
    "诞": "誕",
    "语": "語",
    "说": "說",
    "请": "請",
    "调": "調",
    "谈": "談",
    "谢": "謝",
    "谨": "謹",
    "贞": "貞",
    "负": "負",
    "贡": "貢",
    "财": "財",
    "责": "責",
    "贤": "賢",
    "货": "貨",
    "质": "質",
    "贫": "貧",
    "购": "購",
    "贵": "貴",
    "贸": "貿",
    "费": "費",
    "贺": "賀",
    "资": "資",
    "趋": "趨",
    "车": "車",
    "轨": "軌",
    "军": "軍",
    "转": "轉",
    "轮": "輪",
    "轻": "輕",
    "载": "載",
    "辉": "輝",
    "输": "輸",
    "辖": "轄",
    "辽": "遼",
    "迁": "遷",
    "迈": "邁",
    "违": "違",
    "选": "選",
    "逊": "遜",
    "递": "遞",
    "逻": "邏",
    "遗": "遺",
    "遥": "遙",
    "邻": "鄰",
    "释": "釋",
    "钢": "鋼",
    "钱": "錢",
    "铁": "鐵",
    "铜": "銅",
    "银": "銀",
    "镇": "鎮",
    "镜": "鏡",
    "问": "問",
    "间": "間",
    "闻": "聞",
    "闽": "閩",
    "阁": "閣",
    "阅": "閱",
    "阔": "闊",
    "队": "隊",
    "阵": "陣",
    "阶": "階",
    "陈": "陳",
    "险": "險",
    "随": "隨",
    "隐": "隱",
    "难": "難",
    "静": "靜",
    "项": "項",
    "顺": "順",
    "顾": "顧",
    "领": "領",
    "频": "頻",
    "题": "題",
    "颜": "顏",
    "风": "風",
    "飞": "飛",
    "馆": "館",
    "驻": "駐",
    "驾": "駕",
    "验": "驗",
    "骑": "騎",
    "鱼": "魚",
    "鸟": "鳥",
    "鸡": "雞",
    "鹰": "鷹",
    "齿": "齒",
    "龄": "齡",
    "龟": "龜",
    "陕": "陝",
    "肃": "肅",
    "绥": "綏",
    "远": "遠",
    "龙": "龍",
    "凤": "鳳",
    "头": "頭",
    "红": "紅",
    "绿": "綠",
    "蓝": "藍",
    "黄": "黃",
    "边": "邊",
    "连": "連",
    "进": "進",
    "运": "運",
    "诸": "諸",
    "陆": "陸",
    "际": "際",
    "齐": "齊",
    "兴": "興",
    "壮": "壯",
    "沪": "滬",
    "粤": "粵",
    "琼": "瓊",
    "晋": "晉",
    "赣": "贛",
    "陇": "隴",
    "庄": "莊",
    "恒": "恆",
    "仑": "崙",
    "绳": "繩",
    "儿": "兒",
    "樱": "櫻",
    "驿": "驛",
    "场": "場",
    "坝": "壩",
    "峡": "峽",
    "湾": "灣",
    "渔": "漁",
    "库": "庫",
    "铁": "鐵",
    "线": "線",
    "站": "站",
}
S2T_MUST_INCLUDE = {k: v for k, v in S2T_MUST_INCLUDE.items() if k != v and k not in ("埼", "崎") and v not in ("埼", "崎")}


def load_opencc_t2s():
    text = fetch_text(OPENCC_T2S_URL)
    t2s = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split("\t")
        if len(parts) >= 2:
            trad = parts[0]
            simp = parts[1].split(" ")[0]
            if len(trad) == 1 and len(simp) == 1 and trad != simp:
                if trad in ("埼", "崎") or simp in ("埼", "崎"):
                    continue
                t2s[trad] = simp
    # Ensure key place-name conversions
    t2s["臺"] = "台"
    t2s["恆"] = "恒"
    t2s["瀋"] = "沈"
    return t2s


def convert_str(text, cmap):
    return "".join(cmap.get(ch, ch) for ch in text)


def expand_tw_eng(eng):
    s = re.sub(r"\s+", " ", eng.strip())
    s = re.sub(r"\bDist\.", "District", s)
    s = re.sub(r"\bTwp\.", "Township", s)
    # Fix occasional missing space before District/Township/City if any
    s = re.sub(r"([a-z])(District|Township|City|County)\b", r"\1 \2", s)
    return s


def extract_from_node():
    iso_json = json.dumps(ISO3_TO_ISO2)
    node_script = f"""
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = {json.dumps(ROOT)};
const packs = {{}};
const ctx = {{
  registerMapPack: (p) => {{ packs[p.id] = p; }},
  console
}};
ctx.window = ctx;
vm.createContext(ctx);
const files = [
  'data/admin-data.js',
  'data/packs/jp-pref-pack.js',
  'data/packs/cn-prov-pack.js',
  'data/packs/roc-1949-pack.js',
  'data/packs/world-countries-pack.js',
  'data/capital-data.js',
  'data/landmark-data.js'
];
for (const f of files) {{
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, {{ filename: f }});
}}
const twCounties = vm.runInContext('TAIWAN_ADMIN_DATA.map(c => ({{ name: c.name, towns: c.towns }}))', ctx);
const twTowns = vm.runInContext('ALL_TOWNS.map(t => ({{ countyName: t.countyName, townName: t.townName, fullCountyTown: t.fullCountyTown }}))', ctx);
const capitals = vm.runInContext('CAPITAL_POI_DATA.map(c => ({{ id: c.id, packId: c.packId, parentItemId: c.parentItemId, name: c.name, aliases: c.aliases }}))', ctx);
const landmarks = vm.runInContext('LANDMARK_POI_DATA.map(l => ({{ id: l.id, packId: l.packId, parentItemId: l.parentItemId, name: l.name, aliases: l.aliases }}))', ctx);

const isoMap = {iso_json};
const enNames = new Intl.DisplayNames(['en-US'], {{ type: 'region' }});
const jaNames = new Intl.DisplayNames(['ja'], {{ type: 'region' }});

const worldPack = packs.world_countries;
const worldItems = worldPack.items.map(it => {{
  const iso2 = isoMap[it.id];
  const tw = it.townName;
  const hk = worldPack.getItemDisplayName(it, {{ packOptions: {{ worldNameLocale: 'hk' }} }});
  const cnRaw = worldPack.getItemDisplayName(it, {{ packOptions: {{ worldNameLocale: 'cn' }} }});
  return {{
    id: it.id,
    tw,
    hk,
    cnRaw,
    enCldr: iso2 ? enNames.of(iso2) : '',
    jaCldr: iso2 ? jaNames.of(iso2) : ''
  }};
}});

const result = {{
  twCounties,
  twTowns,
  jpItems: packs.jp_pref.items.map(i => ({{ id: i.id, townName: i.townName }})),
  jpGroups: packs.jp_pref.groups.map(g => g.name),
  cnItems: packs.cn_prov.items.map(i => ({{ id: i.id, townName: i.townName }})),
  cnGroups: packs.cn_prov.groups.map(g => g.name),
  rocItems: packs.roc_1949.items.map(i => ({{ id: i.id, townName: i.townName }})),
  rocGroups: packs.roc_1949.groups.map(g => g.name),
  worldItems,
  worldContinents: worldPack.groups.map(g => g.name),
  worldSubregions: worldPack.subregionFilters.map(s => ({{ id: s.id, label: s.label }})),
  capitals,
  landmarks
}};
process.stdout.write(JSON.stringify(result));
"""
    raw = subprocess.check_output(["node", "-e", node_script], cwd=ROOT)
    return json.loads(raw.decode("utf-8"))


def build_compact_pairs(t2s_full):
    # Collect every CJK character occurring across all data/*.js and data/packs/*.js
    used_chars = set()
    for pattern in ("data/*.js", "data/packs/*.js"):
        for fpath in glob.glob(os.path.join(ROOT, pattern)):
            if "railisland-shapes" in fpath or "i18n-place-names" in fpath:
                continue
            with open(fpath, encoding="utf-8") as fh:
                used_chars.update(re.findall(r"[\u4e00-\u9fff]", fh.read()))

    # t2sPairs: all OpenCC T2S chars used anywhere in data/ + all S2T_MUST_INCLUDE targets
    t2s_selected = {}
    for ch in sorted(used_chars):
        if ch in t2s_full and ch not in ("埼", "崎") and t2s_full[ch] not in ("埼", "崎"):
            t2s_selected[ch] = t2s_full[ch]
    for s_ch, t_ch in S2T_MUST_INCLUDE.items():
        if t_ch not in t2s_selected and t_ch not in ("埼", "崎") and s_ch not in ("埼", "崎"):
            t2s_selected[t_ch] = s_ch

    # s2tPairs: S2T_MUST_INCLUDE + unambiguous 1-to-1 reverses from t2s_selected
    simp_counts = {}
    for t_ch, s_ch in t2s_full.items():
        simp_counts[s_ch] = simp_counts.get(s_ch, 0) + 1

    s2t_selected = dict(S2T_MUST_INCLUDE)
    for t_ch, s_ch in t2s_selected.items():
        if s_ch in s2t_selected or s_ch in S2T_AMBIGUOUS_SKIP:
            continue
        if simp_counts.get(s_ch, 0) == 1 and s_ch not in ("埼", "崎") and t_ch not in ("埼", "崎"):
            s2t_selected[s_ch] = t_ch

    # t2jaPairs: curated Traditional -> Japanese Shinjitai
    t2ja_selected = dict(T2JA_MAP)

    def to_pair_str(mapping):
        return "".join(f"{k}{v}" for k, v in sorted(mapping.items()))

    t2s_pairs = to_pair_str(t2s_selected)
    s2t_pairs = to_pair_str(s2t_selected)
    t2ja_pairs = to_pair_str(t2ja_selected)

    # Strict safety assertions: NEVER conflate 埼 and 崎!
    for label, pstr in (("t2sPairs", t2s_pairs), ("s2tPairs", s2t_pairs), ("t2jaPairs", t2ja_pairs)):
        assert len(pstr) % 2 == 0, f"{label} length must be even"
        seen_k = set()
        for i in range(0, len(pstr), 2):
            a, b = pstr[i], pstr[i + 1]
            assert a != b, f"{label} has identity pair {a}->{b}"
            assert a not in seen_k, f"{label} has duplicate source char {a}"
            seen_k.add(a)
            assert a not in ("埼", "崎") and b not in ("埼", "崎"), f"{label} must never touch 埼/崎!"

    return t2s_pairs, s2t_pairs, t2ja_pairs


def main():
    print("[1/5] Fetching Taiwan MOI CityCountyData.json & OpenCC TSCharacters.txt...")
    tw_moi_raw = json.loads(fetch_text(TW_MOI_URL))
    t2s_full = load_opencc_t2s()
    print(f"      Loaded {len(tw_moi_raw)} MOI county entries & {len(t2s_full)} OpenCC T2S pairs.")

    print("[2/5] Extracting canonical entities & CLDR names via Node.js...")
    data = extract_from_node()

    # Build Taiwan MOI lookup (normalize 台->臺 for matching)
    moi_lookup = {}
    for entry in tw_moi_raw:
        c_norm = entry["CityName"].replace("台", "臺")
        areas = {}
        for area in entry.get("AreaList", []):
            a_norm = area["AreaName"].replace("台", "臺")
            areas[a_norm] = expand_tw_eng(area["AreaEngName"])
        moi_lookup[c_norm] = (expand_tw_eng(entry["CityEngName"]), areas)

    print("[3/5] Building multilingual place-name tables...")

    # --- Taiwan 22 Counties ---
    tw_counties = {}
    for c in data["twCounties"]:
        cname = c["name"]
        assert cname in moi_lookup, f"Missing Taiwan county in MOI data: {cname}"
        c_eng, _ = moi_lookup[cname]
        tw_counties[cname] = {
            "hk": cname,
            "cn": convert_str(cname, t2s_full),
            "ja": convert_str(cname, T2JA_MAP),
            "en": c_eng,
        }

    # --- Taiwan 368 Townships ---
    tw_towns = {}
    for t in data["twTowns"]:
        cname = t["countyName"]
        tname = t["townName"]
        full_key = t["fullCountyTown"]
        _, amap = moi_lookup[cname]
        assert tname in amap, f"Missing Taiwan town in MOI data: {full_key}"
        tw_towns[full_key] = {
            "hk": tname,
            "cn": convert_str(tname, t2s_full),
            "ja": convert_str(tname, T2JA_MAP),
            "en": amap[tname],
        }

    # --- Japan 47 Prefectures ---
    jp_prefs = {}
    for item in data["jpItems"]:
        pid = item["id"]
        tname = item["townName"]
        assert pid in JP_PREF_META, f"Missing JP_PREF_META for {pid}"
        ja_name, en_name, cn_name = JP_PREF_META[pid]
        jp_prefs[pid] = {
            "hk": tname,
            "cn": cn_name,
            "ja": ja_name,
            "en": en_name,
        }

    # Verify all JP groups from pack exist in JP_GROUPS
    for gname in data["jpGroups"]:
        assert gname in JP_GROUPS, f"Missing JP_GROUPS entry: {gname}"

    # --- China 33 Provincial Units ---
    cn_provs = {}
    for item in data["cnItems"]:
        pid = item["id"]
        tname = item["townName"]
        assert pid in CN_PROV_META, f"Missing CN_PROV_META for {pid}"
        ja_name, en_name = CN_PROV_META[pid]
        cn_provs[pid] = {
            "hk": tname,
            "cn": convert_str(tname, t2s_full),
            "ja": ja_name,
            "en": en_name,
        }

    for gname in data["cnGroups"]:
        assert gname in CN_GROUPS, f"Missing CN_GROUPS entry: {gname}"

    # --- ROC 1945/1949 50 Divisions ---
    roc_provs = {}
    for item in data["rocItems"]:
        pid = item["id"]
        tname = item["townName"]
        assert pid in ROC_PROV_META, f"Missing ROC_PROV_META for {pid}"
        ja_name, en_name = ROC_PROV_META[pid]
        roc_provs[pid] = {
            "hk": tname,
            "cn": convert_str(tname, t2s_full),
            "ja": ja_name,
            "en": en_name,
        }

    for gname in data["rocGroups"]:
        assert gname in ROC_GROUPS, f"Missing ROC_GROUPS entry: {gname}"

    # --- World 196 Countries ---
    world_countries = {}
    for item in data["worldItems"]:
        iso3 = item["id"]
        ov = WORLD_CLDR_OVERRIDES.get(iso3, {})
        en_name = ov.get("en") or item["enCldr"]
        ja_name = ov.get("ja") or item["jaCldr"]
        # Replace any stray '&' with 'and' in English names
        en_name = en_name.replace(" & ", " and ").replace("’", "'")
        assert en_name and en_name != ISO3_TO_ISO2.get(iso3), f"Missing EN for {iso3}"
        assert ja_name and ja_name != ISO3_TO_ISO2.get(iso3), f"Missing JA for {iso3}"
        world_countries[iso3] = {
            "tw": item["tw"],
            "hk": item["hk"],
            "cn": convert_str(item["cnRaw"], t2s_full),
            "ja": ja_name,
            "en": en_name,
        }

    for cname in data["worldContinents"]:
        assert cname in WORLD_CONTINENTS, f"Missing WORLD_CONTINENTS entry: {cname}"
    for sr in data["worldSubregions"]:
        assert sr["id"] in WORLD_SUBREGIONS, f"Missing WORLD_SUBREGIONS entry: {sr['id']}"

    # --- 308 Capitals ---
    capitals = {}
    for cap in data["capitals"]:
        cid = cap["id"]
        pid = cap["packId"]
        name = cap["name"]
        if pid == "jp_pref":
            assert cid in JP_CAPITAL_META, f"Missing JP capital meta: {cid}"
            ja_name, en_name = JP_CAPITAL_META[cid]
            capitals[cid] = {
                "hk": name,
                "cn": convert_str(name, t2s_full),
                "ja": ja_name,
                "en": en_name,
            }
        elif pid == "cn_prov":
            assert cid in CN_CAPITAL_META, f"Missing CN capital meta: {cid}"
            ja_name, en_name = CN_CAPITAL_META[cid]
            capitals[cid] = {
                "hk": name,
                "cn": convert_str(name, t2s_full),
                "ja": ja_name,
                "en": en_name,
            }
        elif pid == "roc_1949":
            assert cid in ROC_CAPITAL_META, f"Missing ROC capital meta: {cid}"
            ja_name, en_name = ROC_CAPITAL_META[cid]
            capitals[cid] = {
                "hk": name,
                "cn": convert_str(name, t2s_full),
                "ja": ja_name,
                "en": en_name,
            }
        elif pid == "world_countries":
            iso3 = cap["parentItemId"]
            assert iso3 in WORLD_CAPITAL_META, f"Missing WORLD capital meta: {iso3}"
            hk_name, cn_name, ja_name, en_name = WORLD_CAPITAL_META[iso3]
            capitals[cid] = {
                "hk": hk_name or name,
                "cn": cn_name or convert_str(name, t2s_full),
                "ja": ja_name,
                "en": en_name,
            }
        else:
            raise ValueError(f"Unknown capital packId: {pid}")

    # --- 166 Landmarks ---
    landmarks = {}
    for lm in data["landmarks"]:
        lid = lm["id"]
        assert lid in LANDMARK_META, f"Missing LANDMARK_META for {lid}"
        hk_name, cn_name, ja_name, en_name = LANDMARK_META[lid]
        landmarks[lid] = {
            "hk": hk_name,
            "cn": cn_name,
            "ja": ja_name,
            "en": en_name,
        }

    print("[4/5] Building compact script conversion pairs (t2sPairs / s2tPairs / t2jaPairs)...")
    t2s_pairs, s2t_pairs, t2ja_pairs = build_compact_pairs(t2s_full)

    payload = {
        "locales": SUPPORTED_LOCALES,
        "twCounties": tw_counties,
        "twTowns": tw_towns,
        "jpPrefs": jp_prefs,
        "jpGroups": JP_GROUPS,
        "cnProvs": cn_provs,
        "cnGroups": CN_GROUPS,
        "rocProvs": roc_provs,
        "rocGroups": ROC_GROUPS,
        "worldCountries": world_countries,
        "worldContinents": WORLD_CONTINENTS,
        "worldSubregions": WORLD_SUBREGIONS,
        "capitals": capitals,
        "landmarks": landmarks,
        "specialTiers": SPECIAL_TIERS,
        "t2sPairs": t2s_pairs,
        "s2tPairs": s2t_pairs,
        "t2jaPairs": t2ja_pairs,
    }

    print(f"[5/5] Writing {OUT_PATH}...")
    header = (
        "// =========================================================================\n"
        "// MULTILINGUAL OFFICIAL PLACE NAMES DATASET (zh-TW / zh-HK / zh-CN / ja / en-US)\n"
        "// Auto-generated by scripts/build_i18n_place_names.py — Pure vanilla JS, file:// compatible\n"
        "// Sources: Taiwan MOI (CityCountyData), Unicode CLDR (Intl.DisplayNames), OpenCC TSCharacters\n"
        "// =========================================================================\n"
        "(function (global) {\n"
        "  \"use strict\";\n"
        "  global.GEOMASTER_PLACE_I18N = "
    )
    body = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    footer = ";\n})(typeof window !== \"undefined\" ? window : globalThis);\n"

    with open(OUT_PATH, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(header + body + footer)

    size_kb = os.path.getsize(OUT_PATH) / 1024.0
    print(f"Done! Wrote {OUT_PATH} ({size_kb:.1f} KB)")
    print(
        f"Counts: twCounties={len(tw_counties)}, twTowns={len(tw_towns)}, "
        f"jpPrefs={len(jp_prefs)}, jpGroups={len(JP_GROUPS)}, "
        f"cnProvs={len(cn_provs)}, cnGroups={len(CN_GROUPS)}, "
        f"rocProvs={len(roc_provs)}, rocGroups={len(ROC_GROUPS)}, "
        f"worldCountries={len(world_countries)}, worldContinents={len(WORLD_CONTINENTS)}, "
        f"worldSubregions={len(WORLD_SUBREGIONS)}, capitals={len(capitals)}, "
        f"landmarks={len(landmarks)}, specialTiers={len(SPECIAL_TIERS)}"
    )
    print(
        f"Pairs: t2sPairs={len(t2s_pairs)//2}, s2tPairs={len(s2t_pairs)//2}, t2jaPairs={len(t2ja_pairs)//2}"
    )


if __name__ == "__main__":
    main()
