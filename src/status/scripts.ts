/**
 * The two scripts that write counts. Redis runs each one without letting anything else in between.
 *
 * Upstash bills a script as one command plus one for every redis.call in it. So each day is one JSON
 * record, read once and written once, instead of a counter for every figure.
 *
 * A day: { pulses, records, sums: { name: n }, minutes: { "minute": { name: n } }, failures: [...] }
 * The open tabs: { waiting, minute, inMinute, open: { id: [expires, page, role] } }
 */

const SHARED = `
local function read(text, empty)
  if text then return cjson.decode(text) end
  return empty
end
local function add(to, amounts)
  for name, amount in pairs(amounts) do to[name] = (to[name] or 0) + amount end
end
local function addMinute(day, now, amounts, keep)
  for minute in pairs(day.minutes) do
    if tonumber(minute) <= tonumber(now) - keep then day.minutes[minute] = nil end
  end
  day.minutes[now] = day.minutes[now] or {}
  add(day.minutes[now], amounts)
end
`;

/**
 * One pulse: 3 commands, or 4 when it is a page view.
 * Returns 1 when counted, 0 when this minute is full and -1 when the day is.
 */
export const PULSE_SCRIPT = `${SHARED}
local now, minute, id, page, role, view = tonumber(ARGV[1]), ARGV[2], ARGV[3], ARGV[4], ARGV[5], ARGV[6] == '1'
local tabSeconds, daySeconds, keep = ARGV[7], ARGV[8], tonumber(ARGV[9])
local maxTabs, maxMinute, maxDay = tonumber(ARGV[10]), tonumber(ARGV[11]), tonumber(ARGV[12])

local saved = redis.call('MGET', KEYS[1], KEYS[2])
local tabs = read(saved[1], { open = {} })
local day = read(saved[2], { sums = {}, minutes = {} })

if (day.pulses or 0) + (tabs.waiting or 0) >= maxDay then return -1 end
if tabs.minute ~= minute then tabs.minute, tabs.inMinute = minute, 0 end
if tabs.inMinute >= maxMinute then return 0 end
tabs.inMinute = tabs.inMinute + 1
tabs.waiting = (tabs.waiting or 0) + 1

local count = 0
for other, tab in pairs(tabs.open) do
  if tab[1] <= now then tabs.open[other] = nil else count = count + 1 end
end
if tabs.open[id] or count < maxTabs then tabs.open[id] = { now + tonumber(tabSeconds), page, role } end

if view or tabs.waiting >= 10 then
  day.pulses = (day.pulses or 0) + tabs.waiting
  tabs.waiting = 0
  if view then
    add(day.sums, { views = 1, ['views:' .. page] = 1 })
    addMinute(day, minute, { views = 1 }, keep)
  end
  redis.call('SET', KEYS[2], cjson.encode(day), 'EX', daySeconds)
end
redis.call('SET', KEYS[1], cjson.encode(tabs), 'EX', tabSeconds)
return 1`;

/** What one request used, all together: 3 commands. Returns 1 when counted and -1 when the day is full. */
export const RECORD_SCRIPT = `${SHARED}
local minute, daySeconds, keep, maxDay, maxFailures = ARGV[1], ARGV[2], tonumber(ARGV[3]), tonumber(ARGV[4]), tonumber(ARGV[5])
local use = cjson.decode(ARGV[6])
local day = read(redis.call('GET', KEYS[1]), { sums = {}, minutes = {} })
if (day.records or 0) >= maxDay then return -1 end
day.records = (day.records or 0) + 1
add(day.sums, use.sums)
addMinute(day, minute, use.minute, keep)
if #use.failures > 0 then
  day.failures = day.failures or {}
  for _, failure in ipairs(use.failures) do table.insert(day.failures, 1, failure) end
  while #day.failures > maxFailures do table.remove(day.failures) end
end
redis.call('SET', KEYS[1], cjson.encode(day), 'EX', daySeconds)
return 1`;
