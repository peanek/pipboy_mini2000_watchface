import { createWidget, widget, prop, show_level, align, data_type, event } from '@zos/ui'
import { Time, Battery, Step, HeartRate, Stress, Sleep, Pai, Calorie, FatBurning, Weather } from '@zos/sensor'

const ROOT_IMAGES_PATH = 'images/'
const TERMINAL_FONT = 'fonts/terminal_01.ttf'

// Screenshot Mode: Set to true to lock MAIN & STATS to mock values for store previews (AOD stays live)
const IS_STORE_SCREENSHOT_MODE = false
const SCREENSHOT_MOCK = {
  hours: '21',
  mins: '37',
  dateStr: '01 Nov 2026',
  dayName: 'SUNDAY',
  battery: 50,
  steps: 800,
  calories: 100,
  heartRate: 100,     // > 100 triggers Pose 7 (Combat) automatically!
  stress: 50,
  pai: 100,
  sleepScore: 80,
  exerciseMins: 45,
  forcePose: null,    // Optional: set 1..9 to force a specific Vault Boy pose, or null for automatic!
  temp: '10 C',
  cond: 'SUNNY',
  range: 'min 14C max 24C',
  rad: '2',
  aqi: '1',
  sunrise: '06:25',
  sunset: '18:15'
}

// CRT Terminal Layout & Style Constants (calibrated for wider bg_01.png)
const TERM_X = 72           // Pulled left to match the wider CRT border
const TERM_Y_START = 90     // Top line Y coordinate
const TERM_W = 325          // Expanded to 325 so long lines never clip!
const LINE_H = 22           // Vertical step per line
const FONT_SIZE = 16        // Base Fallout font size
const COLOR_GREEN = 0x22ff22 // Fallout CRT phosphor green
const COLOR_BRIGHT = 0xd0ffaa // Slightly brighter phosphor core for stat numbers

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const STATS_TIMEOUT_MS = 15000 // 15 seconds auto-return to MAIN

const pad = (val) => (val < 10 ? `0${val}` : `${val}`)

// Helper to calculate Y position by row index (0, 1, 2...)
const getLineY = (row) => TERM_Y_START + (row * LINE_H)

// Base style generator with optional overrides object
const termTextStyle = (row, text = '', overrides = {}) => ({
  x: TERM_X,
  y: getLineY(row),
  w: TERM_W,
  h: LINE_H + 4,
  color: COLOR_GREEN,
  text_size: FONT_SIZE,
  align_h: align.LEFT,
  align_v: align.CENTER_V,
  font: TERMINAL_FONT,
  text,
  show_level: show_level.ONLY_NORMAL,
  ...overrides
})

// Safe sensor initializer so missing permissions or unsupported sensors never crash build()
const initSensor = (SensorClass) => {
  try {
    return typeof SensorClass === 'function' ? new SensorClass() : null
  } catch (e) {
    console.log('Sensor init skipped:', e)
    return null
  }
}

// Helper to safely extract numeric values whether a sensor returns a number or { value: number }
const toNumeric = (raw, fallback = 0) => {
  if (typeof raw === 'number' && !isNaN(raw)) return raw
  if (raw && typeof raw === 'object' && typeof raw.value === 'number') return raw.value
  return fallback
}

// Official Zepp OS Weather Index (0-28) lookup table
const WEATHER_STATUS = [
  'CLOUDY',     // 0: Cloudy
  'SHOWER',     // 1: Shower
  'SNOW-SHWR',  // 2: Snow shower
  'CLEAR',      // 3: Sunny / Clear
  'OVERCAST',   // 4: Overcast
  'LGT-RAIN',   // 5: Light rain
  'LGT-SNOW',   // 6: Light snow
  'MOD-RAIN',   // 7: Moderate rain
  'MOD-SNOW',   // 8: Moderate snow
  'HVY-SNOW',   // 9: Heavy snow
  'HVY-RAIN',   // 10: Heavy rain
  'SANDSTORM',  // 11: Sandstorm
  'SLEET',      // 12: Sleet
  'FOGGY',      // 13: Fog
  'HAZE',       // 14: Haze
  'STORM',      // 15: Thundershower
  'BLIZZARD',   // 16: Snowstorm
  'DUST',       // 17: Dust
  'SUPER-RAIN', // 18: Extraordinary rainstorm
  'FREEZ-RAIN', // 19: Rain with hail
  'HAIL-STRM',  // 20: Thundershowers with hail
  'TORRENT',    // 21: Heavy rainstorm
  'SAND-BLOW',  // 22: Sand blowing
  'HVY-SAND',   // 23: Strong sandstorm
  'DOWNPOUR',   // 24: Rainstorm
  'NO-SYNC',    // 25: Unknown weather
  'NIGHT-CLD',  // 26: Cloudy at night
  'NIGHT-SHWR', // 27: Shower at night
  'CLEAR-NGT'   // 28: Clear night
]

WatchFace({
  onInit() {
    console.log('Pip-Boy Mini-2000: Initialized')
  },

  build() {
    console.log('Pip-Boy Mini-2000: Build invoked')

    const timeSensor = new Time()
    const batterySensor = new Battery()
    const weatherSensor = initSensor(Weather)
    const stepSensor = initSensor(Step)
    const hrSensor = initSensor(HeartRate)
    const stressSensor = initSensor(Stress)
    const sleepSensor = initSensor(Sleep)
    const paiSensor = initSensor(Pai)
    const calorieSensor = initSensor(Calorie)
    const fatBurnSensor = initSensor(FatBurning)

    // 1. Background Switcher (Normal & Edit only - pure black in AOD)
    createWidget(widget.WATCHFACE_EDIT_BG, {
      edit_id: 123,
      x: 0,
      y: 0,
      w: 480,
      h: 480,
      bg_config: [
        { id: 1, preview: `${ROOT_IMAGES_PATH}bg/bg_01.png`, path: `${ROOT_IMAGES_PATH}bg/bg_01.png` },
        { id: 2, preview: `${ROOT_IMAGES_PATH}bg/bg_02.png`, path: `${ROOT_IMAGES_PATH}bg/bg_02.png` },
        { id: 3, preview: `${ROOT_IMAGES_PATH}bg/bg_03.png`, path: `${ROOT_IMAGES_PATH}bg/bg_03.png` }
      ],
      count: 3,
      default_id: 3,
      fg: `${ROOT_IMAGES_PATH}bg/mask.png`,
      tips_x: 180,
      tips_y: 425,
      tips_bg: `${ROOT_IMAGES_PATH}bg/tips.png`,
      show_level: show_level.ONLY_NORMAL | show_level.ONLY_EDIT
    })

    // --- TERMINAL HEADER (Normal Mode: Rows 0 & 1) ---
    createWidget(widget.TEXT, termTextStyle(0, '> system initialized'))
    const promptWidget = createWidget(widget.TEXT, termTextStyle(1, '> $_'))

    // =========================================================================
    // [MAIN PAGE] WIDGETS & APP SHORTCUTS (Normal Mode: Rows 3 to 10)
    // =========================================================================

    // Row 3: '> time :' (16px) + Bigger '00.00' (30px) growing UPWARD from the same baseline!
    const timeLabelWidget = createWidget(widget.TEXT, termTextStyle(3, '> time :'))
    const timeValWidget = createWidget(widget.TEXT, termTextStyle(3, '--.--', {
      x: TERM_X + 86,
      y: getLineY(3) - 15,
      w: 160,
      h: LINE_H + 18,
      text_size: 38,
      color: COLOR_BRIGHT
    }))

    // Row 4: Date
    const dateWidget = createWidget(widget.TEXT, termTextStyle(4, '> date : -- --- ----'))

    // Row 5: Weekday (New!)
    const weekdayWidget = createWidget(widget.TEXT, termTextStyle(5, '> weekday : ------'))

    // Rows 5 & 6: Weather
    const weatherLine1Widget = createWidget(widget.TEXT, termTextStyle(6, '> weather : -- C, NO-SYNC'))
    const weatherLine2Widget = createWidget(widget.TEXT, termTextStyle(7, 'min --C max --C'))

    // Row 7: Combined '> rad : 0 UV   aqi : 0/6'
    // In screenshot mode, use widget.TEXT with mock numbers so simulator doesn't show '-'
    const radLabelWidget = createWidget(widget.TEXT, termTextStyle(8, '> rad :', { w: 75 }))
    const radValWidget = IS_STORE_SCREENSHOT_MODE
      ? createWidget(widget.TEXT, termTextStyle(8, SCREENSHOT_MOCK.rad, {
          x: TERM_X + 75,
          w: 26,
          align_h: align.RIGHT
        }))
      : createWidget(widget.TEXT_FONT, termTextStyle(8, '', {
          x: TERM_X + 75,
          w: 26,
          align_h: align.RIGHT,
          type: data_type.UVI,
          unit_type: 0,
          invalid_text: '-'
        }))
    const radUnitWidget = createWidget(widget.TEXT, termTextStyle(8, 'UV', {
      x: TERM_X + 106,
      w: 40
    }))

    const aqiLabelWidget = createWidget(widget.TEXT, termTextStyle(8, 'aqi :', {
      x: TERM_X + 156,
      w: 54
    }))
    const aqiValWidget = IS_STORE_SCREENSHOT_MODE
      ? createWidget(widget.TEXT, termTextStyle(8, SCREENSHOT_MOCK.aqi, {
          x: TERM_X + 210,
          w: 18,
          align_h: align.RIGHT
        }))
      : createWidget(widget.TEXT_FONT, termTextStyle(8, '', {
          x: TERM_X + 210,
          w: 18,
          align_h: align.RIGHT,
          type: data_type.AQI,
          unit_type: 0,
          invalid_text: '-'
        }))
    const aqiMaxWidget = createWidget(widget.TEXT, termTextStyle(8, '/6', {
      x: TERM_X + 230,
      w: 40
    }))

    // Row 8 is left blank as a spacer
    const sunWidget = createWidget(widget.TEXT, termTextStyle(10, '> sun : rise --:--, set --:--'))
    const powerWidget = createWidget(widget.TEXT, termTextStyle(11, '> power : -- %'))

    // Interactive App Connectors for MAIN Page
    const timeClick = createWidget(widget.IMG_CLICK, {
      x: TERM_X, y: getLineY(3) - 8, w: TERM_W, h: LINE_H + 8,
      type: data_type.ALARM_CLOCK, show_level: show_level.ONLY_NORMAL
    })
    const weatherClick = createWidget(widget.IMG_CLICK, {
      x: TERM_X, y: getLineY(5), w: TERM_W, h: LINE_H * 2,
      type: data_type.WEATHER, show_level: show_level.ONLY_NORMAL
    })
    const radClick = createWidget(widget.IMG_CLICK, {
      x: TERM_X, y: getLineY(7), w: 145, h: LINE_H,
      type: data_type.UVI, show_level: show_level.ONLY_NORMAL
    })
    const aqiClick = createWidget(widget.IMG_CLICK, {
      x: TERM_X + 150, y: getLineY(7), w: 130, h: LINE_H,
      type: data_type.AQI, show_level: show_level.ONLY_NORMAL
    })
    const sunClick = createWidget(widget.IMG_CLICK, {
      x: TERM_X, y: getLineY(9), w: TERM_W, h: LINE_H,
      type: data_type.SUN_CURRENT, show_level: show_level.ONLY_NORMAL
    })
    const powerClick = createWidget(widget.IMG_CLICK, {
      x: TERM_X, y: getLineY(10), w: TERM_W, h: LINE_H,
      type: data_type.BATTERY, show_level: show_level.ONLY_NORMAL
    })

    const mainWidgets = [
      timeLabelWidget,
      timeValWidget,
      dateWidget,
      weekdayWidget,
      weatherLine1Widget,
      weatherLine2Widget,
      radLabelWidget,
      radValWidget,
      radUnitWidget,
      aqiLabelWidget,
      aqiValWidget,
      aqiMaxWidget,
      sunWidget,
      powerWidget,
      timeClick,
      weatherClick,
      radClick,
      aqiClick,
      sunClick,
      powerClick
    ]

    // =========================================================================
    // [STATS PAGE] WIDGETS + LIMB APP CONNECTORS (Hidden by default)
    // =========================================================================
    const statsWidgets = []

    const createStatBlock = (label, x, y, w = 96, initialVal = '0', clickType = null) => {
      const lblWidget = createWidget(widget.TEXT, {
        x,
        y,
        w,
        h: 18,
        color: COLOR_GREEN,
        text_size: 13,
        align_h: align.CENTER_H,
        align_v: align.CENTER_V,
        font: TERMINAL_FONT,
        text: label,
        show_level: show_level.ONLY_NORMAL
      })
      lblWidget.setProperty(prop.VISIBLE, false)

      const valWidget = createWidget(widget.TEXT, {
        x,
        y: y + 18,
        w,
        h: 22,
        color: COLOR_BRIGHT,
        text_size: 16,
        align_h: align.CENTER_H,
        align_v: align.CENTER_V,
        font: TERMINAL_FONT,
        text: initialVal,
        show_level: show_level.ONLY_NORMAL
      })
      valWidget.setProperty(prop.VISIBLE, false)

      statsWidgets.push(lblWidget, valWidget)

      if (clickType !== null) {
        const clickWidget = createWidget(widget.IMG_CLICK, {
          x,
          y,
          w,
          h: 42,
          type: clickType,
          show_level: show_level.ONLY_NORMAL
        })
        clickWidget.setProperty(prop.VISIBLE, false)
        statsWidgets.push(clickWidget)
      }

      return {
        setText(str) {
          valWidget.setProperty(prop.MORE, { text: str })
        }
      }
    }

    // Center Vault Boy at native 124x180 size (no auto_scale)
    const VB_W = 124
    const VB_H = 180
    const VB_X = 240 - Math.round(VB_W / 2)
    const VB_Y = 174

    const vaultBoyWidget = createWidget(widget.IMG, {
      x: VB_X,
      y: VB_Y,
      w: VB_W,
      h: VB_H,
      auto_scale: false,
      src: `${ROOT_IMAGES_PATH}vault_boy/vault_boy_01.png`,
      show_level: show_level.ONLY_NORMAL
    })
    vaultBoyWidget.setProperty(prop.VISIBLE, false)

    // Tap Vault Boy directly to open Heart Rate / Vitals
    const vbClickWidget = createWidget(widget.IMG_CLICK, {
      x: VB_X,
      y: VB_Y,
      w: VB_W,
      h: VB_H,
      type: data_type.HEART,
      show_level: show_level.ONLY_NORMAL
    })
    vbClickWidget.setProperty(prop.VISIBLE, false)

    statsWidgets.push(vaultBoyWidget, vbClickWidget)

    // 5 Barless Stat Blocks + App Connectors
    const stressStat = createStatBlock('STRESS', 192, 134, 96,  '0',  data_type.STRESS)     // Head
    const calStat    = createStatBlock('CAL',    84,  220, 100, '0',  data_type.CAL)        // Left Arm
    const bpmStat    = createStatBlock('BPM',    296, 220, 100, '--', data_type.HEART)      // Right Arm
    const stepsStat  = createStatBlock('STEPS',  105, 330, 110, '0',  data_type.STEP)       // Left Leg
    const paiStat    = createStatBlock('PAI',    265, 330, 110, '0',  data_type.PAI_WEEKLY) // Right Leg

    // =========================================================================
    // [AOD] DEDICATED WIDGETS (Always uses live sensor data, untouched by mock)
    // =========================================================================
    createWidget(widget.TEXT, termTextStyle(0, '> system initialized', {
      show_level: show_level.ONAL_AOD
    }))
    createWidget(widget.TEXT, termTextStyle(1, '> $_', {
      show_level: show_level.ONAL_AOD
    }))
    createWidget(widget.TEXT, termTextStyle(3, '> time :', {
      show_level: show_level.ONAL_AOD
    }))
    const aodTimeValWidget = createWidget(widget.TEXT, termTextStyle(3, '--.--', {
      x: TERM_X + 86,
      y: getLineY(3) - 15,
      w: 160,
      h: LINE_H + 18,
      text_size: 38,
      color: COLOR_BRIGHT,
      show_level: show_level.ONAL_AOD
    }))
    const aodDateWidget = createWidget(widget.TEXT, termTextStyle(4, '> date : -- --- ----', {
      show_level: show_level.ONAL_AOD
    }))
    const aodWeekdayWidget = createWidget(widget.TEXT, termTextStyle(5, '> weekday : ------', {
      show_level: show_level.ONAL_AOD
    }))

    // --- TYPEWRITER ANIMATION HELPER ---
    const typingTimers = {}

    const clearAllTypingTimers = () => {
      Object.keys(typingTimers).forEach((key) => {
        if (typingTimers[key]) {
          clearInterval(typingTimers[key])
          typingTimers[key] = null
        }
      })
    }

    const typeLine = (key, targetWidget, prefix, newValue) => {
      if (typingTimers[key]) clearInterval(typingTimers[key])
      let index = 0
      targetWidget.setProperty(prop.MORE, { text: `${prefix}_` })

      typingTimers[key] = setInterval(() => {
        index++
        const sub = newValue.substring(0, index)
        const cursor = index < newValue.length ? '_' : ''
        targetWidget.setProperty(prop.MORE, { text: `${prefix}${sub}${cursor}` })

        if (index >= newValue.length) {
          clearInterval(typingTimers[key])
          typingTimers[key] = null
        }
      }, 55)
    }

    // --- BATTERY-SAFE BLINKING CURSOR FOR '> $_' ---
    let isScreenAwake = true
    let cursorTimer = null
    let cursorVisible = true

    const startCursorBlink = () => {
      if (cursorTimer) clearInterval(cursorTimer)
      cursorVisible = true
      promptWidget.setProperty(prop.MORE, { text: '> $_' })

      cursorTimer = setInterval(() => {
        cursorVisible = !cursorVisible
        promptWidget.setProperty(prop.MORE, {
          text: cursorVisible ? '> $_' : '> $'
        })
      }, 1000)
    }

    const stopCursorBlink = () => {
      if (cursorTimer) {
        clearInterval(cursorTimer)
        cursorTimer = null
      }
      cursorVisible = true
      promptWidget.setProperty(prop.MORE, { text: '> $_' })
    }

    // --- STATS TELEMETRY & POSE ENGINE (Runs on-demand when STATS is opened) ---
    const state = {
      battery: 100,
      steps: 0,
      calories: 0,
      heartRate: 70,
      stress: 0,
      pai: 0,
      sleepScore: 0,
      exerciseMins: 0
    }

    let lastPoseId = 1
    let lastStepsVal = -1
    let lastCalVal = -1
    let lastHrVal = -1
    let lastStressVal = -1
    let lastPaiVal = -1

    const updatePose = () => {
      let targetPose = 1
      if (IS_STORE_SCREENSHOT_MODE && SCREENSHOT_MOCK.forcePose) {
        targetPose = SCREENSHOT_MOCK.forcePose
      } else if (state.pai > 120) {
        targetPose = 8
      } else if (state.heartRate > 100) {
        targetPose = 7
      } else if (state.calories > 1500) {
        targetPose = 9 // Nuka-Cola pose (> 1500 kcal)
      } else if (state.exerciseMins > 60) {
        targetPose = 6
      } else if (state.steps > 8000) {
        targetPose = 5
      } else if (state.stress > 75) {
        targetPose = 4
      } else if (state.battery < 25) {
        targetPose = 3
      } else if (state.sleepScore > 80) {
        targetPose = 2
      }

      if (targetPose !== lastPoseId) {
        lastPoseId = targetPose
        vaultBoyWidget.setProperty(prop.MORE, {
          src: `${ROOT_IMAGES_PATH}vault_boy/vault_boy_${pad(targetPose)}.png`
        })
      }
    }

    const updateStatsTelemetry = () => {
      try {
        if (batterySensor?.getCurrent) {
          state.battery = toNumeric(batterySensor.getCurrent(), 100)
        }
        if (stepSensor?.getCurrent) {
          state.steps = toNumeric(stepSensor.getCurrent(), 0)
        }
        if (calorieSensor?.getCurrent) {
          state.calories = toNumeric(calorieSensor.getCurrent(), 0)
        }
        if (hrSensor) {
          const curHr = hrSensor.getCurrent ? toNumeric(hrSensor.getCurrent(), 0) : 0
          const lastHr = hrSensor.getLast ? toNumeric(hrSensor.getLast(), 0) : 0
          state.heartRate = curHr > 0 ? curHr : (lastHr > 0 ? lastHr : 70)
        }
        if (stressSensor?.getCurrent) {
          state.stress = toNumeric(stressSensor.getCurrent(), 0)
        }
        if (paiSensor) {
          if (typeof paiSensor.getTotal === 'function') {
            state.pai = toNumeric(paiSensor.getTotal(), 0)
          } else if (typeof paiSensor.getTotalPAI === 'function') {
            state.pai = toNumeric(paiSensor.getTotalPAI(), 0)
          }
        }
        if (sleepSensor?.getInfo) {
          const sleepInfo = sleepSensor.getInfo()
          if (sleepInfo && typeof sleepInfo.score === 'number') {
            state.sleepScore = sleepInfo.score
          }
        }
        if (fatBurnSensor?.getCurrent) {
          state.exerciseMins = toNumeric(fatBurnSensor.getCurrent(), 0)
        }
      } catch (err) {
        console.log('Stats telemetry read error:', err)
      }

      // Override with mock telemetry if Screenshot Mode is enabled
      if (IS_STORE_SCREENSHOT_MODE) {
        state.battery = SCREENSHOT_MOCK.battery
        state.steps = SCREENSHOT_MOCK.steps
        state.calories = SCREENSHOT_MOCK.calories
        state.heartRate = SCREENSHOT_MOCK.heartRate
        state.stress = SCREENSHOT_MOCK.stress
        state.pai = SCREENSHOT_MOCK.pai
        state.sleepScore = SCREENSHOT_MOCK.sleepScore
        state.exerciseMins = SCREENSHOT_MOCK.exerciseMins
      }

      if (state.steps !== lastStepsVal) {
        lastStepsVal = state.steps
        stepsStat.setText(String(state.steps))
      }
      if (state.calories !== lastCalVal) {
        lastCalVal = state.calories
        calStat.setText(String(state.calories))
      }
      if (state.heartRate !== lastHrVal) {
        lastHrVal = state.heartRate
        bpmStat.setText(String(state.heartRate))
      }
      if (state.stress !== lastStressVal) {
        lastStressVal = state.stress
        stressStat.setText(String(state.stress))
      }
      if (state.pai !== lastPaiVal) {
        lastPaiVal = state.pai
        paiStat.setText(String(state.pai))
      }

      updatePose()
    }

    // --- PAGE SWITCHER (MAIN <-> STATS) WITH 15s AUTO-RETURN ---
    let currentPage = 'MAIN'
    let statsTimeoutTimer = null

    const clearStatsTimeout = () => {
      if (statsTimeoutTimer) {
        clearTimeout(statsTimeoutTimer)
        statsTimeoutTimer = null
      }
    }

    const switchPage = (targetPage) => {
      clearStatsTimeout()

      if (targetPage === 'STATS' && isScreenAwake) {
        statsTimeoutTimer = setTimeout(() => {
          statsTimeoutTimer = null
          switchPage('MAIN')
        }, STATS_TIMEOUT_MS)
      }

      if (currentPage === targetPage) return
      currentPage = targetPage

      const isMain = currentPage === 'MAIN'

      if (!isMain) {
        clearAllTypingTimers()
        if (lastTimeStr) timeValWidget.setProperty(prop.MORE, { text: lastTimeStr })
        if (lastDateStr) dateWidget.setProperty(prop.MORE, { text: `> date : ${lastDateStr}` })
        updateStatsTelemetry()
      }

      for (let i = 0; i < mainWidgets.length; i++) {
        mainWidgets[i].setProperty(prop.VISIBLE, isMain)
      }
      for (let i = 0; i < statsWidgets.length; i++) {
        statsWidgets[i].setProperty(prop.VISIBLE, !isMain)
      }
    }

    // --- TOUCH ZONES FOR 'MAIN' & 'STATS' HARDWARE BUTTONS ---
    const mainBtnTouch = createWidget(widget.TEXT, {
      x: 95,
      y: 382,
      w: 140,
      h: 60,
      text: '',
      show_level: show_level.ONLY_NORMAL
    })
    mainBtnTouch.addEventListener(event.CLICK_UP, () => {
      switchPage('MAIN')
    })

    const statsBtnTouch = createWidget(widget.TEXT, {
      x: 245,
      y: 382,
      w: 140,
      h: 60,
      text: '',
      show_level: show_level.ONLY_NORMAL
    })
    statsBtnTouch.addEventListener(event.CLICK_UP, () => {
      switchPage('STATS')
    })

    // --- UPDATE LOGIC ---
    let lastTimeStr = ''
    let lastDateStr = ''
    let lastBatteryLevel = -1

    const updateWeatherAndSun = () => {
      if (IS_STORE_SCREENSHOT_MODE) {
        weatherLine1Widget.setProperty(prop.MORE, {
          text: `> weather : ${SCREENSHOT_MOCK.temp}, ${SCREENSHOT_MOCK.cond}`
        })
        weatherLine2Widget.setProperty(prop.MORE, {
          text: SCREENSHOT_MOCK.range
        })
        sunWidget.setProperty(prop.MORE, {
          text: `> sun : rise ${SCREENSHOT_MOCK.sunrise}, set ${SCREENSHOT_MOCK.sunset}`
        })
        return
      }

      try {
        const wData = weatherSensor?.getForecast?.()
        const today = wData?.forecastData?.data?.[0]
        const tideToday = wData?.tideData?.data?.[0]

        if (tideToday?.sunrise && tideToday?.sunset) {
          const riseStr = `${pad(tideToday.sunrise.hour)}:${pad(tideToday.sunrise.minute)}`
          const setStr = `${pad(tideToday.sunset.hour)}:${pad(tideToday.sunset.minute)}`
          sunWidget.setProperty(prop.MORE, {
            text: `> sun : rise ${riseStr}, set ${setStr}`
          })
        }

        if (today) {
          const hasHighLow = typeof today.high === 'number' && typeof today.low === 'number'
          const tempVal = today.cur ?? wData?.cur ?? (hasHighLow ? Math.round((today.high + today.low) / 2) : today.high)
          const statusStr = WEATHER_STATUS[today.index] || 'NO-SYNC'
          const tempStr = tempVal !== undefined ? `${tempVal} C` : '-- C'
          const rangeStr = hasHighLow ? `min ${today.low}C max ${today.high}C` : 'min --C max --C'

          weatherLine1Widget.setProperty(prop.MORE, {
            text: `> weather : ${tempStr}, ${statusStr}`
          })
          weatherLine2Widget.setProperty(prop.MORE, {
            text: rangeStr
          })
        }
      } catch (err) {
        console.log('Weather error:', err)
      }
    }

    const updateBattery = () => {
      const level = IS_STORE_SCREENSHOT_MODE
        ? SCREENSHOT_MOCK.battery
        : (batterySensor && typeof batterySensor.getCurrent === 'function'
            ? toNumeric(batterySensor.getCurrent(), 100)
            : 100)

      state.battery = level
      if (level === lastBatteryLevel) return
      lastBatteryLevel = level

      powerWidget.setProperty(prop.MORE, {
        text: `> power : ${level} %`
      })
    }

    const DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']

    const updateTimeAndDate = (animate = true) => {
      const liveHours = pad(timeSensor.getHours())
      const liveMins = pad(timeSensor.getMinutes())
      const liveTimeStr = `${liveHours}.${liveMins}`

      const dateNum = timeSensor.getDate ? timeSensor.getDate() : new Date().getDate()
      const monthIdx = timeSensor.getMonth ? (timeSensor.getMonth() - 1) % 12 : new Date().getMonth()
      const year = timeSensor.getFullYear ? timeSensor.getFullYear() : new Date().getFullYear()
      const liveDateStr = `${pad(dateNum)} ${MONTHS[monthIdx]} ${year}`

      const dayIdx = timeSensor.getDay ? timeSensor.getDay() % 7 : new Date().getDay()
      const liveWeekdayStr = DAYS[dayIdx]

      // 1. Always update AOD widgets with LIVE sensor data
      aodTimeValWidget.setProperty(prop.MORE, { text: liveTimeStr })
      aodDateWidget.setProperty(prop.MORE, { text: `> date : ${liveDateStr}` })
      aodWeekdayWidget.setProperty(prop.MORE, { text: `> weekday : ${liveWeekdayStr}` })

      // 2. Normal Mode MAIN page (supports screenshot mock if active)
      const mainTimeStr = IS_STORE_SCREENSHOT_MODE ? `${SCREENSHOT_MOCK.hours}.${SCREENSHOT_MOCK.mins}` : liveTimeStr
      const mainDateStr = IS_STORE_SCREENSHOT_MODE ? SCREENSHOT_MOCK.dateStr : liveDateStr
      const mainWeekdayStr = IS_STORE_SCREENSHOT_MODE ? SCREENSHOT_MOCK.dayName : liveWeekdayStr

      const shouldAnimate = animate && isScreenAwake && currentPage === 'MAIN'

      if (mainTimeStr !== lastTimeStr) {
        lastTimeStr = mainTimeStr
        shouldAnimate
          ? typeLine('time', timeValWidget, '', mainTimeStr)
          : timeValWidget.setProperty(prop.MORE, { text: mainTimeStr })
      }

      if (mainDateStr !== lastDateStr) {
        lastDateStr = mainDateStr
        shouldAnimate
          ? typeLine('date', dateWidget, '> date : ', mainDateStr)
          : dateWidget.setProperty(prop.MORE, { text: `> date : ${mainDateStr}` })
      }

      weekdayWidget.setProperty(prop.MORE, { text: `> weekday : ${mainWeekdayStr}` })

      if (isScreenAwake) {
        if (currentPage === 'MAIN') {
          updateWeatherAndSun()
        } else {
          updateStatsTelemetry()
        }
      }
    }

    const refreshAll = (animate = false) => {
      updateTimeAndDate(animate)
      updateBattery()
      updateWeatherAndSun()
    }

    // Initial boot
    refreshAll(true)
    startCursorBlink()

    // Lifecycle listener: resets to MAIN on sleep/AOD and on wake
    createWidget(widget.WIDGET_DELEGATE, {
      resume_call: () => {
        isScreenAwake = true
        switchPage('MAIN')
        refreshAll(false)
        startCursorBlink()
      },
      pause_call: () => {
        isScreenAwake = false
        switchPage('MAIN')
        stopCursorBlink()
        clearAllTypingTimers()
        timeValWidget.setProperty(prop.MORE, { text: lastTimeStr })
        dateWidget.setProperty(prop.MORE, { text: `> date : ${lastDateStr}` })
      }
    })

    timeSensor.onPerMinute(() => updateTimeAndDate(true))
    if (typeof batterySensor.onChange === 'function') {
      batterySensor.onChange(updateBattery)
    }

    this.cleanup = () => {
      clearStatsTimeout()
      stopCursorBlink()
      clearAllTypingTimers()
      if (batterySensor && typeof batterySensor.offChange === 'function') {
        batterySensor.offChange(updateBattery)
      }
    }
  },

  onDestroy() {
    if (typeof this.cleanup === 'function') {
      this.cleanup()
    }
    console.log('Pip-Boy Mini-2000: Destroy invoked')
  }
})