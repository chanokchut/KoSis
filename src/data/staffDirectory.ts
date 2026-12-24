export type StaffTier = 'T1' | 'T2-mgr' | 'T2-admin' | 'T2-tech' | 'T3-support';

export interface StaffMember {
  id: string;
  order: number;
  fullNameTh: string;
  nickname: string;
  fullNameEn: string;
  position: string;
  tier: StaffTier;
  email: string;
  phone: string;
  phoneRaw: string;
  unit: string;
}

export interface StaffTierMeta {
  id: StaffTier;
  label: string;
  shortLabel: string;
  badgeClass: string;
  avatarBg: string;
}

export const STAFF_TIER_LIST: StaffTierMeta[] = [
  {
    id: 'T1',
    label: 'ผู้บริหารและผู้เชี่ยวชาญพิเศษ (T1)',
    shortLabel: 'ผู้บริหาร / เชี่ยวชาญ',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    avatarBg: 'bg-blue-700 text-white',
  },
  {
    id: 'T2-mgr',
    label: 'ผู้จัดการ (T2)',
    shortLabel: 'ผู้จัดการ',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    avatarBg: 'bg-indigo-700 text-white',
  },
  {
    id: 'T2-tech',
    label: 'นักวิชาการหลักประกันสุขภาพ (T2)',
    shortLabel: 'นักวิชาการ',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    avatarBg: 'bg-emerald-700 text-white',
  },
  {
    id: 'T2-admin',
    label: 'นักบริหารงานหลักประกันสุขภาพ (T2)',
    shortLabel: 'นักบริหารงาน',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    avatarBg: 'bg-teal-700 text-white',
  },
  {
    id: 'T3-support',
    label: 'เจ้าหน้าที่และจ้างเหมาบริการ (T3)',
    shortLabel: 'เจ้าหน้าที่ / จ้างเหมา',
    badgeClass: 'bg-stone-100 text-stone-700 border-stone-200',
    avatarBg: 'bg-stone-600 text-white',
  },
];

export const STAFF_DIRECTORY_SOURCE = 'https://office.nhso.go.th/iphone/';
export const STAFF_DIRECTORY_UPDATED = '2026-12-24';

export const STAFF_DIRECTORY: StaffMember[] = [
  {
    "id": "sawitree-v",
    "order": 1,
    "fullNameTh": "นางสาวิตรี วิษณุโยธิน",
    "nickname": "แป๋ว",
    "fullNameEn": "Sawitree Visanuyothin",
    "position": "ผู้อำนวยการสำนักงานหลักประกันสุขภาพแห่งชาติเขต (T1)",
    "tier": "T1",
    "email": "sawitree.v@nhso.go.th",
    "phone": "081-064-3420",
    "phoneRaw": "0810643420",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "swatchai-k",
    "order": 2,
    "fullNameTh": "นายสวัสดิ์ชัย คล้ายทอง",
    "nickname": "ป๋อง",
    "fullNameEn": "Swatchai Klaythong",
    "position": "ผู้อำนวยการกลุ่ม (T1)",
    "tier": "T1",
    "email": "swatchai.k@nhso.go.th",
    "phone": "090-197-5226",
    "phoneRaw": "0901975226",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "wanta-w",
    "order": 3,
    "fullNameTh": "นางวันทา หวังเลี้ยงกลาง",
    "nickname": "ติ๋ม",
    "fullNameEn": "Wanta Weangleangklang",
    "position": "ผู้อำนวยการกลุ่ม (T1)",
    "tier": "T1",
    "email": "wanta.w@nhso.go.th",
    "phone": "092-246-5755",
    "phoneRaw": "0922465755",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "adsadawut-s",
    "order": 4,
    "fullNameTh": "นายอัษฎาวุธ สาระสิทธิ์",
    "nickname": "วุธ",
    "fullNameEn": "Adsadawut Sarasit",
    "position": "ผู้อำนวยการกลุ่ม (T1)",
    "tier": "T1",
    "email": "adsadawut.s@nhso.go.th",
    "phone": "084-544-1004",
    "phoneRaw": "0845441004",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "saichol-pi",
    "order": 5,
    "fullNameTh": "นายสายชล พิมพ์เกาะ",
    "nickname": "วิช",
    "fullNameEn": "Saichol Pimkoh",
    "position": "ผู้อำนวยการกลุ่ม (T1)",
    "tier": "T1",
    "email": "saichol.pi@nhso.go.th",
    "phone": "086-622-8111",
    "phoneRaw": "0866228111",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "pornpis-n",
    "order": 6,
    "fullNameTh": "นางพรพิศ หนองขุ่นสาร",
    "nickname": "น้อย",
    "fullNameEn": "Pornpis Nongkhunsarn",
    "position": "ผู้เชี่ยวชาญพิเศษ (T1)",
    "tier": "T1",
    "email": "pornpis.n@nhso.go.th",
    "phone": "081-170-3915",
    "phoneRaw": "0811703915",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "udomsak-b",
    "order": 7,
    "fullNameTh": "นายอุดมศักดิ์ บุญอร่ามพงษ์",
    "nickname": "บึม",
    "fullNameEn": "Udomsak Boonarampong",
    "position": "ผู้เชี่ยวชาญพิเศษ (T1)",
    "tier": "T1",
    "email": "udomsak.b@nhso.go.th",
    "phone": "090-197-5180",
    "phoneRaw": "0901975180",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "saneewan-s",
    "order": 8,
    "fullNameTh": "นางสาวเสนีย์วรรณ์ เสนียุทธ์",
    "nickname": "ยุ้ย",
    "fullNameEn": "Saneewan Saneeyut",
    "position": "ผู้จัดการ (T2)",
    "tier": "T2-mgr",
    "email": "saneewan.s@nhso.go.th",
    "phone": "090-197-5224",
    "phoneRaw": "0901975224",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "athittaya-m",
    "order": 9,
    "fullNameTh": "นายอทิตยะ มาศมนัส",
    "nickname": "มิน",
    "fullNameEn": "Athittaya Mastmanat",
    "position": "ผู้จัดการ (T2)",
    "tier": "T2-mgr",
    "email": "athittaya.m@nhso.go.th",
    "phone": "099-414-5419",
    "phoneRaw": "0994145419",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "arnit-r",
    "order": 10,
    "fullNameTh": "นายอานิตย์ โรจนอภิพัฒน์",
    "nickname": "นิตย์",
    "fullNameEn": "Arnit Rodjana-apipaht",
    "position": "นักวิชาการหลักประกันสุขภาพ (T2)",
    "tier": "T2-tech",
    "email": "arnit.r@nhso.go.th",
    "phone": "090-197-5229",
    "phoneRaw": "0901975229",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "pronpimol-p",
    "order": 11,
    "fullNameTh": "นางสาวพรพิมล ภูสองชั้น",
    "nickname": "ปู",
    "fullNameEn": "Pronpimol Phusongchan",
    "position": "นักวิชาการหลักประกันสุขภาพ (T2)",
    "tier": "T2-tech",
    "email": "pronpimol.p@nhso.go.th",
    "phone": "061-397-9405",
    "phoneRaw": "0613979405",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "patraporn-s",
    "order": 12,
    "fullNameTh": "นางสาวภัทราพร โสมาบุตร",
    "nickname": "น้อย",
    "fullNameEn": "Patraporn Somabutr",
    "position": "นักวิชาการหลักประกันสุขภาพ (T2)",
    "tier": "T2-tech",
    "email": "patraporn.s@nhso.go.th",
    "phone": "090-197-5181",
    "phoneRaw": "0901975181",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "pongpaka-p",
    "order": 13,
    "fullNameTh": "นางสาวพงศ์ผกา ภัณฑลักษณ์",
    "nickname": "แอมป์",
    "fullNameEn": "Pongpaka Puntaluck",
    "position": "นักวิชาการหลักประกันสุขภาพ (T2)",
    "tier": "T2-tech",
    "email": "pongpaka.p@nhso.go.th",
    "phone": "090-880-8234",
    "phoneRaw": "0908808234",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "jitravadee-a",
    "order": 14,
    "fullNameTh": "นางสาวจิตราวดี อาศรัยป่า",
    "nickname": "เจี๊ยบ",
    "fullNameEn": "Chittrawadi Arsaipa",
    "position": "นักวิชาการหลักประกันสุขภาพ (T2)",
    "tier": "T2-tech",
    "email": "jitravadee.a@nhso.go.th",
    "phone": "090-197-5231",
    "phoneRaw": "0901975231",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "chanokchut-y",
    "order": 15,
    "fullNameTh": "นางสาวชนกฉัตร อย่าเสียสัตย์",
    "nickname": "ปอยนุ่น",
    "fullNameEn": "Chanokchut Yasiasat",
    "position": "นักวิชาการหลักประกันสุขภาพ (T2)",
    "tier": "T2-tech",
    "email": "chanokchut.y@nhso.go.th",
    "phone": "085-859-8488",
    "phoneRaw": "0858598488",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "sakulrat-a",
    "order": 16,
    "fullNameTh": "นางสาวสกุลรัตน์ อภัยศรี",
    "nickname": "แป้ง",
    "fullNameEn": "Sakulrat Apaisri",
    "position": "นักวิชาการหลักประกันสุขภาพ (T2)",
    "tier": "T2-tech",
    "email": "sakulrat.a@nhso.go.th",
    "phone": "083-655-6946",
    "phoneRaw": "0836556946",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "wiwat-p",
    "order": 17,
    "fullNameTh": "นายวิวัฒน์ ปัญชุมภู",
    "nickname": "โชค",
    "fullNameEn": "Wiwat Panchumphu",
    "position": "นักวิชาการหลักประกันสุขภาพ (T2)",
    "tier": "T2-tech",
    "email": "wiwat.p@nhso.go.th",
    "phone": "092-246-5745",
    "phoneRaw": "0922465745",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "netnapa-p",
    "order": 18,
    "fullNameTh": "นางเนตรนภา ประชายะกา",
    "nickname": "แหม่ม",
    "fullNameEn": "Netnapa Prachayaka",
    "position": "นักวิชาการหลักประกันสุขภาพ (T2)",
    "tier": "T2-tech",
    "email": "netnapa.p@nhso.go.th",
    "phone": "061-421-4602",
    "phoneRaw": "0614214602",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "charin-k",
    "order": 19,
    "fullNameTh": "นายชรินทร์ ขวัญเกตุ",
    "nickname": "เก่ง",
    "fullNameEn": "Charin Khwanket",
    "position": "นักวิชาการหลักประกันสุขภาพ (T2)",
    "tier": "T2-tech",
    "email": "charin.k@nhso.go.th",
    "phone": "090-197-5198",
    "phoneRaw": "0901975198",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "patchara-k",
    "order": 20,
    "fullNameTh": "นายพัชร กกสูงเนิน",
    "nickname": "อั๋น",
    "fullNameEn": "Patchara Koksungnoen",
    "position": "นักวิชาการหลักประกันสุขภาพ (T2)",
    "tier": "T2-tech",
    "email": "patchara.k@nhso.go.th",
    "phone": "081-321-9250",
    "phoneRaw": "0813219250",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "kharuhut-s",
    "order": 21,
    "fullNameTh": "นายคฤหัสถ์ ทรวงโพธิ์",
    "nickname": "โดนัท",
    "fullNameEn": "Kharuhut Suangpho",
    "position": "นักวิชาการหลักประกันสุขภาพ (T2)",
    "tier": "T2-tech",
    "email": "kharuhut.s@nhso.go.th",
    "phone": "080-073-5952",
    "phoneRaw": "0800735952",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "kornkanok-n",
    "order": 22,
    "fullNameTh": "นางสาวกรกนก น้อยคำภา",
    "nickname": "กร",
    "fullNameEn": "Kornkanok Noichumpha",
    "position": "นักบริหารงานหลักประกันสุขภาพ (T2)",
    "tier": "T2-admin",
    "email": "kornkanok.n@nhso.go.th",
    "phone": "064-287-9392",
    "phoneRaw": "0642879392",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "wanidcharat-k",
    "order": 23,
    "fullNameTh": "นางสาววณิชชารัตน์ เกลี้ยกลาง",
    "nickname": "อี๊ด",
    "fullNameEn": "Wanidcharat Kliaklang",
    "position": "นักบริหารงานหลักประกันสุขภาพ (T2)",
    "tier": "T2-admin",
    "email": "wanidcharat.k@nhso.go.th",
    "phone": "080-020-0919",
    "phoneRaw": "0800200919",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "pimchanok-f",
    "order": 24,
    "fullNameTh": "นางพิมพ์ชนก ฟูบุญมา",
    "nickname": "ตั๊กแตน",
    "fullNameEn": "Pimchanok Foobunma",
    "position": "นักบริหารงานหลักประกันสุขภาพ (T2)",
    "tier": "T2-admin",
    "email": "pimchanok.f@nhso.go.th",
    "phone": "092-119-1220",
    "phoneRaw": "0921191220",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "supannee-c",
    "order": 25,
    "fullNameTh": "นางสาวสุพรรณี ชูเวช",
    "nickname": "เปิ้ล",
    "fullNameEn": "Supannee Choowet",
    "position": "นักบริหารงานหลักประกันสุขภาพ (T2)",
    "tier": "T2-admin",
    "email": "supannee.c@nhso.go.th",
    "phone": "098-279-7696",
    "phoneRaw": "0982797696",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "kanjana-h",
    "order": 26,
    "fullNameTh": "นางสาวกาญจณา หินทองหลาง",
    "nickname": "กานต์",
    "fullNameEn": "Kanjana Hinthonglang",
    "position": "นักบริหารงานหลักประกันสุขภาพ (T2)",
    "tier": "T2-admin",
    "email": "kanjana.h@nhso.go.th",
    "phone": "088-044-8862",
    "phoneRaw": "0880448862",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "patchareeporn-s",
    "order": 27,
    "fullNameTh": "นางสาวพัชรีพร สมสอาด",
    "nickname": "หลิน",
    "fullNameEn": "Patchareeporn Somsa-ard",
    "position": "นักบริหารงานหลักประกันสุขภาพ (T2)",
    "tier": "T2-admin",
    "email": "patchareeporn.s@nhso.go.th",
    "phone": "061-421-6200",
    "phoneRaw": "0614216200",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "sapunyason-c",
    "order": 28,
    "fullNameTh": "นางสาวศปรรณยศร ชุติรดากุล",
    "nickname": "",
    "fullNameEn": "Sapunyason Chutiradakun",
    "position": "นักบริหารงานหลักประกันสุขภาพ (T2)",
    "tier": "T2-admin",
    "email": "sapunyason.c@nhso.go.th",
    "phone": "062-629-3291",
    "phoneRaw": "0626293291",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "chutikan-s",
    "order": 29,
    "fullNameTh": "นางสาวชุติกาญจน์ ศรีจันทร์",
    "nickname": "บิวตี้",
    "fullNameEn": "Chutikan Srichan",
    "position": "นักบริหารงานหลักประกันสุขภาพ (T2)",
    "tier": "T2-admin",
    "email": "chutikan.s@nhso.go.th",
    "phone": "087-490-9446",
    "phoneRaw": "0874909446",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "intuon-k",
    "order": 30,
    "fullNameTh": "นางสาวอินทุอร ขามสันเทียะ",
    "nickname": "แอน",
    "fullNameEn": "Intuon Khamsanthia",
    "position": "นักบริหารงานหลักประกันสุขภาพ (T2)",
    "tier": "T2-admin",
    "email": "intuon.k@nhso.go.th",
    "phone": "083-366-3187",
    "phoneRaw": "0833663187",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "akira-c",
    "order": 31,
    "fullNameTh": "นายอคิรา เจนประโคน",
    "nickname": "ก๊อต",
    "fullNameEn": "Akira Chenprakhon",
    "position": "นักบริหารงานหลักประกันสุขภาพ (T2)",
    "tier": "T2-admin",
    "email": "akira.c@nhso.go.th",
    "phone": "092-539-7474",
    "phoneRaw": "0925397474",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "wiyada-r",
    "order": 32,
    "fullNameTh": "นางสาววิยะดา รัตนอัน",
    "nickname": "แพรว",
    "fullNameEn": "Wiyada Rattanaun",
    "position": "นักบริหารงานหลักประกันสุขภาพ (T2)",
    "tier": "T2-admin",
    "email": "wiyada.r@nhso.go.th",
    "phone": "098-182-3308",
    "phoneRaw": "0981823308",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "natchon-m",
    "order": 33,
    "fullNameTh": "นางณัชชนม์ มงคลชาติ",
    "nickname": "โบว์",
    "fullNameEn": "Natchon Mongkhonchart",
    "position": "นักบริหารงานหลักประกันสุขภาพ (T2)",
    "tier": "T2-admin",
    "email": "natchon.m@nhso.go.th",
    "phone": "086-257-4622",
    "phoneRaw": "0862574622",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "samlarn-p",
    "order": 34,
    "fullNameTh": "นายสำราญ ภูมิจันทึก",
    "nickname": "",
    "fullNameEn": "Samlarn Phoomjanthuk",
    "position": "เจ้าหน้าที่ยานพาหนะ (T3)",
    "tier": "T3-support",
    "email": "samlarn.p@nhso.go.th",
    "phone": "090-197-5232",
    "phoneRaw": "0901975232",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "chawarit-s",
    "order": 35,
    "fullNameTh": "นายชวฤทธิ์ แสงโทโพธิ์",
    "nickname": "",
    "fullNameEn": "Chawarit Sangtopho",
    "position": "เจ้าหน้าที่ยานพาหนะ (T3)",
    "tier": "T3-support",
    "email": "chawarit.s@nhso.go.th",
    "phone": "090-197-5285",
    "phoneRaw": "0901975285",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "satjarak-s",
    "order": 36,
    "fullNameTh": "นายสัจรักษ์ สัจภคพงศ์",
    "nickname": "เปเป้",
    "fullNameEn": "Satjarak Sajbhakapongs",
    "position": "พนักงานจ้างเหมาบริการ งานขับรถยนต์ (งานขับรถยนต์)",
    "tier": "T3-support",
    "email": "satjarak.s@nhso.go.th",
    "phone": "062-442-6876",
    "phoneRaw": "0624426876",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "prarinda-k",
    "order": 37,
    "fullNameTh": "นางประรินดา โคตรกำพี้",
    "nickname": "เจี๊ยบ",
    "fullNameEn": "Prarinda Kotrkomepe",
    "position": "พนักงานจ้างเหมาบริการ งานทำความสะอาด (งานทำความสะอาด)",
    "tier": "T3-support",
    "email": "prarinda.k@nhso.go.th",
    "phone": "044-248-870",
    "phoneRaw": "044248870",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "tipanun-n",
    "order": 38,
    "fullNameTh": "นางสาวทิพานัน เนื่องยินดี",
    "nickname": "แยม",
    "fullNameEn": "Tipanun Nuangyindee",
    "position": "พนักงานจ้างเหมาบริการ งานธุรการ (งานธุรการ)",
    "tier": "T3-support",
    "email": "tipanun.n@nhso.go.th",
    "phone": "080-666-2416",
    "phoneRaw": "0806662416",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  },
  {
    "id": "malinee-s",
    "order": 39,
    "fullNameTh": "นางสาวมาลินี สุกิจพัฒนคุณ",
    "nickname": "เปิ้ล",
    "fullNameEn": "Malinee Sukitphathanakun",
    "position": "พนักงานจ้างเหมาบริการ งานธุรการ (งานสนับสนุน)",
    "tier": "T3-support",
    "email": "malinee.s@nhso.go.th",
    "phone": "081-345-3366",
    "phoneRaw": "0813453366",
    "unit": "สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา"
  }
];

export function getStaffTierMeta(tier: StaffTier): StaffTierMeta {
  return STAFF_TIER_LIST.find((t) => t.id === tier) ?? STAFF_TIER_LIST[STAFF_TIER_LIST.length - 1];
}
