export function formatDateTime(value) {
  if (!value) return '未设置'
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

export function isPast(value) {
  return value ? new Date(value).getTime() < Date.now() : false
}

export function nowLocalInputValue() {
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}

export function isWithinCheckinWindow(meetupTime, hours = 1) {
  if (!meetupTime) return false
  const meetup = new Date(meetupTime).getTime()
  const now = Date.now()
  const windowMs = hours * 60 * 60 * 1000
  return now >= meetup - windowMs && now <= meetup + windowMs
}

export function getMinutesUntilMeetup(meetupTime) {
  if (!meetupTime) return 0
  const meetup = new Date(meetupTime).getTime()
  const now = Date.now()
  return Math.round((meetup - now) / 60000)
}
