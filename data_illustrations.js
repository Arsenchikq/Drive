window.PDD_ILLUS = {
  // 1. Intersection: Equal roads (Помеха справа)
  inter_equal: `<svg viewBox="0 0 320 175" style="width:100%;border-radius:14px;background:#1A1F2E;display:block;">
    <rect x="0" y="62" width="320" height="52" fill="#2F3545"/>
    <rect x="128" y="0" width="64" height="175" fill="#2F3545"/>
    <line x1="0" y1="88" x2="124" y2="88" stroke="#FFF" stroke-width="2" stroke-dasharray="10 8"/>
    <line x1="196" y1="88" x2="320" y2="88" stroke="#FFF" stroke-width="2" stroke-dasharray="10 8"/>
    <line x1="160" y1="0" x2="160" y2="58" stroke="#FFF" stroke-width="2" stroke-dasharray="10 8"/>
    <line x1="160" y1="118" x2="160" y2="175" stroke="#FFF" stroke-width="2" stroke-dasharray="10 8"/>
    <!-- Car A (Blue, going up from bottom) -->
    <rect x="166" y="128" width="20" height="34" rx="5" fill="#3B82F6" stroke="#FFF" stroke-width="1.5"/>
    <text x="176" y="149" text-anchor="middle" fill="#FFF" font-size="11" font-weight="900">А</text>
    <path d="M176 124 V92" stroke="#3B82F6" stroke-width="3" stroke-dasharray="4 3"/>
    <polygon points="176,84 171,94 181,94" fill="#3B82F6"/>
    <!-- Car B (Coral, coming from right - помеха справа!) -->
    <rect x="218" y="68" width="34" height="20" rx="5" fill="#FF3D77" stroke="#FFF" stroke-width="1.5"/>
    <text x="235" y="82" text-anchor="middle" fill="#FFF" font-size="11" font-weight="900">Б</text>
    <path d="M214 78 H168" stroke="#FF3D77" stroke-width="3" stroke-dasharray="4 3"/>
    <polygon points="160,78 170,73 170,83" fill="#FF3D77"/>
    <rect x="8" y="8" width="112" height="24" rx="8" fill="rgba(0,0,0,0.55)"/>
    <text x="64" y="24" text-anchor="middle" fill="#FFD166" font-size="10.5" font-weight="800">Равнозначный</text>
  </svg>`,

  // 2. Intersection: Main road vs Secondary road
  inter_main: `<svg viewBox="0 0 320 175" style="width:100%;border-radius:14px;background:#1A1F2E;display:block;">
    <rect x="0" y="62" width="320" height="52" fill="#2F3545"/>
    <rect x="128" y="0" width="64" height="175" fill="#2F3545"/>
    <line x1="0" y1="88" x2="124" y2="88" stroke="#FFD166" stroke-width="2.5"/>
    <line x1="196" y1="88" x2="320" y2="88" stroke="#FFD166" stroke-width="2.5"/>
    <!-- Sign 2.1 Главная дорога -->
    <polygon points="212,118 224,130 212,142 200,130" fill="#FFD100" stroke="#FFF" stroke-width="2.5"/>
    <!-- Sign 2.4 Уступи дорогу -->
    <polygon points="104,122 124,122 114,140" fill="#FFF" stroke="#E52521" stroke-width="3"/>
    <!-- Car 1 on Main -->
    <rect x="64" y="92" width="36" height="18" rx="4" fill="#00E396" stroke="#FFF" stroke-width="1.5"/>
    <text x="82" y="105" text-anchor="middle" fill="#0C0D14" font-size="10" font-weight="900">1</text>
    <path d="M104 101 H148" stroke="#00E396" stroke-width="3"/>
    <polygon points="155,101 146,96 146,106" fill="#00E396"/>
    <!-- Car 2 on Secondary -->
    <rect x="166" y="128" width="20" height="34" rx="4" fill="#FF8E53" stroke="#FFF" stroke-width="1.5"/>
    <text x="176" y="149" text-anchor="middle" fill="#FFF" font-size="10" font-weight="900">2</text>
    <rect x="8" y="8" width="114" height="24" rx="8" fill="rgba(0,0,0,0.55)"/>
    <text x="65" y="24" text-anchor="middle" fill="#00E396" font-size="10.5" font-weight="800">Главная дорога</text>
  </svg>`,

  // 3. Roundabout (Круговое движение)
  roundabout: `<svg viewBox="0 0 320 175" style="width:100%;border-radius:14px;background:#1A1F2E;display:block;">
    <rect x="0" y="68" width="320" height="40" fill="#2F3545"/>
    <rect x="140" y="0" width="40" height="175" fill="#2F3545"/>
    <circle cx="160" cy="88" r="52" fill="#2F3545" stroke="#FFF" stroke-width="1.5" stroke-dasharray="8 6"/>
    <circle cx="160" cy="88" r="24" fill="#1D6F42" stroke="#FFF" stroke-width="2"/>
    <!-- Counter-clockwise arrows -->
    <path d="M160 50 A38 38 0 0 0 124 84" fill="none" stroke="#00E396" stroke-width="3"/>
    <polygon points="122,90 119,80 129,82" fill="#00E396"/>
    <!-- Car on circle -->
    <rect x="142" y="42" width="26" height="14" rx="4" fill="#00E396" stroke="#FFF" stroke-width="1.2"/>
    <text x="155" y="53" text-anchor="middle" fill="#000" font-size="9" font-weight="900">КРУГ</text>
    <!-- Car entering -->
    <rect x="228" y="72" width="28" height="15" rx="4" fill="#FF5B6B" stroke="#FFF" stroke-width="1.2"/>
    <polygon points="210,115 228,115 219,131" fill="#FFF" stroke="#E52521" stroke-width="2.5"/>
    <circle cx="96" cy="126" r="13" fill="#0066CC" stroke="#FFF" stroke-width="1.5"/>
    <circle cx="96" cy="126" r="6" fill="none" stroke="#FFF" stroke-width="2" stroke-dasharray="8 5"/>
    <text x="54" y="24" text-anchor="middle" fill="#FFD166" font-size="11" font-weight="800">Знак 4.3 Круг</text>
  </svg>`,

  // 4. Traffic Light with Green Arrow + Red Main
  tl_arrow: `<svg viewBox="0 0 320 165" style="width:100%;border-radius:14px;background:#1A1F2E;display:block;">
    <rect x="112" y="18" width="46" height="128" rx="10" fill="#11131C" stroke="#475569" stroke-width="2.5"/>
    <circle cx="135" cy="44" r="14" fill="#FF2442"/>
    <circle cx="135" cy="82" r="14" fill="#3B3212"/>
    <circle cx="135" cy="120" r="14" fill="#0E3022"/>
    <rect x="162" y="98" width="44" height="44" rx="10" fill="#11131C" stroke="#475569" stroke-width="2.5"/>
    <circle cx="184" cy="120" r="15" fill="#003822"/>
    <path d="M175 120 H193 M193 120 L187 114 M193 120 L187 126" stroke="#00FF88" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="160" y="158" text-anchor="middle" fill="#CBD5E1" font-size="11" font-weight="700">Красный + доп. секция: уступи другим!</text>
  </svg>`,

  // 5. Road Markings 1.1, 1.3, 1.5, 1.11
  markings: `<svg viewBox="0 0 320 165" style="width:100%;border-radius:14px;background:#262B38;display:block;">
    <!-- 4 horizontal lanes demo -->
    <line x1="16" y1="30" x2="304" y2="30" stroke="#FFF" stroke-width="4"/>
    <text x="160" y="21" text-anchor="middle" fill="#FF8E53" font-size="11" font-weight="800">1.1 — Одинарная сплошная (пересекать запрещено)</text>
    <line x1="16" y1="68" x2="304" y2="68" stroke="#FFF" stroke-width="3"/>
    <line x1="16" y1="74" x2="304" y2="74" stroke="#FFF" stroke-width="3"/>
    <text x="160" y="60" text-anchor="middle" fill="#FF5B6B" font-size="11" font-weight="800">1.3 — Двойная сплошная (4+ полосы, встречка!)</text>
    <line x1="16" y1="108" x2="304" y2="108" stroke="#FFF" stroke-width="3" stroke-dasharray="18 14"/>
    <text x="160" y="100" text-anchor="middle" fill="#00E396" font-size="11" font-weight="800">1.5 — Прерывистая (пересекать можно с любой стороны)</text>
    <line x1="16" y1="142" x2="304" y2="142" stroke="#FFF" stroke-width="3"/>
    <line x1="16" y1="148" x2="304" y2="148" stroke="#FFF" stroke-width="3" stroke-dasharray="16 12"/>
    <text x="160" y="134" text-anchor="middle" fill="#FFD166" font-size="11" font-weight="800">1.11 — Сплошная + прерывистая (можно со стороны прерывистой)</text>
  </svg>`,

  // 6. Moto 2-row positioning vs Sidecar
  moto_lanes: `<svg viewBox="0 0 320 165" style="width:100%;border-radius:14px;background:#232836;display:block;">
    <line x1="0" y1="84" x2="320" y2="84" stroke="#FFF" stroke-width="2" stroke-dasharray="14 10"/>
    <!-- Top lane: 2 motorcycles side by side -->
    <rect x="64" y="24" width="38" height="14" rx="7" fill="#00E396"/>
    <rect x="64" y="48" width="38" height="14" rx="7" fill="#00E396"/>
    <text x="200" y="46" text-anchor="middle" fill="#00E396" font-size="11.5" font-weight="800">✓ 2-колёсные без коляски: в 2 ряда</text>
    <!-- Bottom lane: Motorcycle with sidecar -->
    <rect x="64" y="106" width="38" height="14" rx="6" fill="#FF8E53"/>
    <rect x="70" y="122" width="26" height="12" rx="4" fill="#FFD166"/>
    <text x="205" y="124" text-anchor="middle" fill="#FFD166" font-size="11.5" font-weight="800">С коляской: только в 1 ряд</text>
  </svg>`,

  // 7. Truck 3-lane highway rule
  truck_lanes: `<svg viewBox="0 0 320 170" style="width:100%;border-radius:14px;background:#232836;display:block;">
    <line x1="0" y1="58" x2="320" y2="58" stroke="#FFF" stroke-width="2" stroke-dasharray="14 10"/>
    <line x1="0" y1="112" x2="320" y2="112" stroke="#FFF" stroke-width="2" stroke-dasharray="14 10"/>
    <!-- Lane 3 (leftmost) - forbidden for straight -->
    <rect x="20" y="16" width="280" height="30" rx="6" fill="rgba(255,61,119,0.2)" stroke="#FF3D77" stroke-dasharray="4 4"/>
    <text x="160" y="35" text-anchor="middle" fill="#FF6B85" font-size="11.5" font-weight="800">✕ 3-я (крайняя левая): >3,5 т только поворот налево!</text>
    <!-- Lane 2 -->
    <rect x="44" y="72" width="66" height="26" rx="5" fill="#FF8E53" stroke="#FFF" stroke-width="1.5"/>
    <text x="77" y="89" text-anchor="middle" fill="#FFF" font-size="10" font-weight="900">&gt; 3,5 т</text>
    <text x="210" y="89" text-anchor="middle" fill="#00E396" font-size="11" font-weight="800">✓ 2-я полоса: разрешено</text>
    <!-- Lane 1 -->
    <rect x="44" y="126" width="66" height="26" rx="5" fill="#00E396" stroke="#FFF" stroke-width="1.5"/>
    <text x="77" y="143" text-anchor="middle" fill="#000" font-size="10" font-weight="900">&gt; 3,5 т</text>
    <text x="210" y="143" text-anchor="middle" fill="#00E396" font-size="11" font-weight="800">✓ 1-я (правая): основная</text>
  </svg>`,

  // 8. Truck cargo overhang 1m / 0.4m
  truck_cargo: `<svg viewBox="0 0 320 165" style="width:100%;border-radius:14px;background:#1A1F2E;display:block;">
    <rect x="55" y="54" width="135" height="58" rx="6" fill="#3B82F6" stroke="#FFF" stroke-width="2"/>
    <rect x="192" y="62" width="44" height="42" rx="6" fill="#1D4ED8" stroke="#FFF" stroke-width="2"/>
    <!-- Overhanging beam -->
    <rect x="14" y="74" width="60" height="18" fill="#FF8E53"/>
    <rect x="14" y="74" width="12" height="18" fill="#FF2442" stroke="#FFF" stroke-width="1.5"/>
    <text x="160" y="28" text-anchor="middle" fill="#FFD166" font-size="11.5" font-weight="800">Выступ груза: сзади/спереди &gt; 1 м • сбоку &gt; 0,4 м</text>
    <text x="160" y="142" text-anchor="middle" fill="#CBD5E1" font-size="11" font-weight="700">Обязателен щиток «Крупногабаритный груз» (белый/красный)</text>
  </svg>`,

  // 9. Bus Lane "A" and Bus Stop Priority
  bus_stop: `<svg viewBox="0 0 320 165" style="width:100%;border-radius:14px;background:#232836;display:block;">
    <line x1="0" y1="84" x2="320" y2="84" stroke="#FFF" stroke-width="2.5"/>
    <!-- Bus lane A -->
    <rect x="0" y="86" width="320" height="79" fill="rgba(255,184,48,0.12)"/>
    <text x="275" y="138" text-anchor="middle" fill="#FFD166" font-size="40" font-weight="900">А</text>
    <!-- Bus leaving stop -->
    <rect x="30" y="108" width="84" height="32" rx="6" fill="#00E396" stroke="#FFF" stroke-width="1.8"/>
    <text x="72" y="128" text-anchor="middle" fill="#000" font-size="11" font-weight="900">АВТОБУС</text>
    <path d="M114 114 Q146 94 172 62" fill="none" stroke="#00E396" stroke-width="3" stroke-dasharray="6 4"/>
    <polygon points="176,56 165,61 174,69" fill="#00E396"/>
    <!-- Car yielding -->
    <rect x="70" y="34" width="44" height="22" rx="5" fill="#FF5B6B" stroke="#FFF" stroke-width="1.5"/>
    <text x="195" y="30" text-anchor="middle" fill="#FFF" font-size="11" font-weight="800">В городе: УСТУПИ автобусу от остановки!</text>
  </svg>`,

  // 10. Traffic Officer Right Hand Forward
  officer_right: `<svg viewBox="0 0 320 165" style="width:100%;border-radius:14px;background:#1A1F2E;display:block;">
    <!-- Officer top-down/front schematic -->
    <circle cx="160" cy="46" r="14" fill="#3B82F6" stroke="#FFF" stroke-width="2"/>
    <rect x="145" y="62" width="30" height="44" rx="8" fill="#1E3A8A" stroke="#FFF" stroke-width="2"/>
    <!-- Baton extended right/forward -->
    <line x1="175" y1="74" x2="224" y2="74" stroke="#FFF" stroke-width="6" stroke-linecap="round"/>
    <line x1="204" y1="74" x2="224" y2="74" stroke="#FF2442" stroke-width="6" stroke-linecap="round"/>
    <text x="76" y="76" text-anchor="middle" fill="#00E396" font-size="11" font-weight="800">Левый бок:</text>
    <text x="76" y="92" text-anchor="middle" fill="#00E396" font-size="10.5" font-weight="700">ВО ВСЕ СТОРОНЫ</text>
    <text x="255" y="102" text-anchor="middle" fill="#FF5B6B" font-size="11" font-weight="800">Правый бок:</text>
    <text x="255" y="118" text-anchor="middle" fill="#FF5B6B" font-size="10.5" font-weight="700">СТОП!</text>
    <text x="160" y="144" text-anchor="middle" fill="#FFD166" font-size="11.5" font-weight="800">Со стороны груди — ТОЛЬКО НАПРАВО</text>
  </svg>`,

  // 11. Towing flexible rope 4-6m
  towing: `<svg viewBox="0 0 320 150" style="width:100%;border-radius:14px;background:#1A1F2E;display:block;">
    <rect x="26" y="64" width="76" height="36" rx="8" fill="#FF5B6B" stroke="#FFF" stroke-width="2"/>
    <text x="64" y="86" text-anchor="middle" fill="#FFF" font-size="10" font-weight="800">АВАРИЙКА</text>
    <rect x="218" y="64" width="76" height="36" rx="8" fill="#00E396" stroke="#FFF" stroke-width="2"/>
    <text x="256" y="86" text-anchor="middle" fill="#000" font-size="10" font-weight="800">ТЯГАЧ</text>
    <line x1="102" y1="82" x2="218" y2="82" stroke="#FFD166" stroke-width="3.5" stroke-dasharray="8 4"/>
    <rect x="135" y="72" width="14" height="20" fill="#FF2442" stroke="#FFF" stroke-width="1.5"/>
    <rect x="171" y="72" width="14" height="20" fill="#FF2442" stroke="#FFF" stroke-width="1.5"/>
    <text x="160" y="34" text-anchor="middle" fill="#FFD166" font-size="12" font-weight="800">Гибкая сцепка: от 4 до 6 метров (макс. 50 км/ч)</text>
    <text x="160" y="130" text-anchor="middle" fill="#CBD5E1" font-size="11">В гололедицу буксировка на гибкой сцепке ЗАПРЕЩЕНА</text>
  </svg>`,

  // 12. Railway crossing 100m overtake ban / 50m parking ban
  railway: `<svg viewBox="0 0 320 160" style="width:100%;border-radius:14px;background:#1A1F2E;display:block;">
    <rect x="0" y="54" width="320" height="52" fill="#2F3545"/>
    <line x1="210" y1="0" x2="210" y2="160" stroke="#94A3B8" stroke-width="5"/>
    <line x1="236" y1="0" x2="236" y2="160" stroke="#94A3B8" stroke-width="5"/>
    <path d="M204 20H242M204 42H242M204 64H242M204 86H242M204 108H242M204 130H242M204 150H242" stroke="#64748B" stroke-width="3"/>
    <rect x="34" y="80" width="42" height="20" rx="5" fill="#3B82F6" stroke="#FFF" stroke-width="1.5"/>
    <line x1="76" y1="90" x2="204" y2="90" stroke="#FF5B6B" stroke-width="2" stroke-dasharray="6 4"/>
    <text x="108" y="30" text-anchor="middle" fill="#FF6B85" font-size="11.5" font-weight="800">Обгон запрещён за 100 м до Ж/Д!</text>
    <text x="108" y="138" text-anchor="middle" fill="#FFD166" font-size="11.5" font-weight="800">Стоянка запрещена ближе 50 м!</text>
  </svg>`,
  // 13. Convoy in fog / blizzard (Глава 26 ПДД РК)
  convoy_fog: `<svg viewBox="0 0 320 160" style="width:100%;border-radius:14px;background:linear-gradient(180deg,#334155,#1E293B);display:block;">
    <rect x="0" y="70" width="320" height="58" fill="#2B313F"/>
    <line x1="0" y1="99" x2="320" y2="99" stroke="#CBD5E1" stroke-width="2" stroke-dasharray="14 10"/>
    <!-- Police escort car -->
    <rect x="226" y="76" width="54" height="20" rx="5" fill="#E2E8F0" stroke="#005BBB" stroke-width="2"/>
    <rect x="246" y="72" width="14" height="4" rx="2" fill="#3B82F6"/>
    <!-- Convoy cars with headlights -->
    <rect x="134" y="77" width="48" height="19" rx="5" fill="#475569" stroke="#FFF" stroke-width="1.2"/>
    <polygon points="182,81 214,74 214,98 182,92" fill="rgba(255,230,140,0.28)"/>
    <rect x="46" y="77" width="48" height="19" rx="5" fill="#3B82F6" stroke="#FFF" stroke-width="1.2"/>
    <polygon points="94,81 126,74 126,98 94,92" fill="rgba(255,230,140,0.28)"/>
    <text x="160" y="28" text-anchor="middle" fill="#FFD166" font-size="11.5" font-weight="800">Глава 26: Колонна в туман/буран — ОБГОН ЗАПРЕЩЁН</text>
    <text x="160" y="146" text-anchor="middle" fill="#CBD5E1" font-size="10.5" font-weight="700">Ближний свет + противотуманки • Строго в 1 ряд</text>
  </svg>`
};
