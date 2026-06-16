import { computed, reactive, watch } from 'vue'
import {
  createActivity,
  createRegistration,
  createReview,
  loadBoardState,
  saveBoardState,
} from '../services/activityStore'
import { isPast, isWithinCheckinWindow } from '../utils/date'

export function useBoard() {
  const state = reactive(loadBoardState())

  watch(
    state,
    () => {
      saveBoardState(state)
    },
    { deep: true }
  )

  const registrationsByActivity = computed(() => {
    return state.registrations.reduce((map, item) => {
      map[item.activityId] = map[item.activityId] || []
      map[item.activityId].push(item)
      return map
    }, {})
  })

  const reviewsByActivity = computed(() => {
    return state.reviews.reduce((map, item) => {
      map[item.activityId] = map[item.activityId] || []
      map[item.activityId].push(item)
      return map
    }, {})
  })

  function getRegistrationCount(activityId) {
    return registrationsByActivity.value[activityId]?.length || 0
  }

  function getReviews(activityId) {
    return reviewsByActivity.value[activityId] || []
  }

  function getAverageRating(activityId) {
    const reviews = getReviews(activityId)
    if (!reviews.length) return 0
    const total = reviews.reduce((sum, item) => sum + item.activityRating, 0)
    return Number((total / reviews.length).toFixed(1))
  }

  function getCheckinStats(activityId) {
    const regs = registrationsByActivity.value[activityId] || []
    const total = regs.length
    const arrived = regs.filter((r) => r.checkinStatus === '已到').length
    const late = regs.filter((r) => r.checkinStatus === '迟到').length
    const absent = regs.filter((r) => r.checkinStatus === '缺席').length
    const unchecked = regs.filter((r) => !r.checkinStatus).length
    const attended = arrived + late
    const attendanceRate = total > 0 ? Math.round((attended / total) * 100) : 0
    const absentRate = total > 0 ? Math.round((absent / total) * 100) : 0
    return { total, arrived, late, absent, unchecked, attended, attendanceRate, absentRate }
  }

  function getActivityMeta(activity) {
    const joined = getRegistrationCount(activity.id)
    const rating = getAverageRating(activity.id)
    const progress = Math.min(100, Math.round((joined / activity.capacity) * 100))
    const checkinStats = getCheckinStats(activity.id)
    return {
      joined,
      rating,
      progress,
      isFull: joined >= activity.capacity,
      isEnded: activity.status === '已结束' || isPast(activity.meetupTime),
      isDeadlinePast: isPast(activity.signupDeadline),
      isFavorite: state.favorites.includes(activity.id),
      canCheckin: isWithinCheckinWindow(activity.meetupTime),
      checkinStats,
    }
  }

  const rankedActivities = computed(() => {
    return [...state.activities]
      .map((activity) => {
        const joined = getRegistrationCount(activity.id)
        const rating = getAverageRating(activity.id)
        const score = joined * 2 + rating * 3
        return { ...activity, score, joined, rating }
      })
      .sort((a, b) => b.score - a.score)
  })

  const myJoinedActivities = computed(() => {
    const profileName = state.profile.name.trim().toLowerCase()
    const profileContact = state.profile.contact.trim().toLowerCase()
    const matchedRegistrations = state.registrations.filter((item) => {
      const name = item.name.trim().toLowerCase()
      const contact = item.contact.trim().toLowerCase()
      if (!profileName && !profileContact) return true
      return (profileName && name === profileName) || (profileContact && contact === profileContact)
    })
    const joinedIds = new Set(matchedRegistrations.map((item) => item.activityId))
    return state.activities
      .filter((activity) => joinedIds.has(activity.id))
      .map((activity) => ({ ...activity, meta: getActivityMeta(activity) }))
  })

  function addActivity(payload) {
    state.activities.unshift(createActivity(payload))
  }

  function updateActivityStatus(activityId, status) {
    const activity = state.activities.find((item) => item.id === activityId)
    if (activity) activity.status = status
  }

  function addRegistration(activityId, payload) {
    const activity = state.activities.find((item) => item.id === activityId)
    if (!activity) return { ok: false, message: '活动不存在' }

    const meta = getActivityMeta(activity)
    if (meta.isEnded) return { ok: false, message: '活动已结束，无法报名' }
    if (meta.isDeadlinePast) return { ok: false, message: '报名已截止' }
    if (meta.isFull || activity.status === '已满员') return { ok: false, message: '活动已满员' }

    state.registrations.push(createRegistration(activityId, payload))

    if (getRegistrationCount(activityId) >= activity.capacity) {
      activity.status = '已满员'
    }

    return { ok: true, message: '报名成功' }
  }

  function toggleFavorite(activityId) {
    const index = state.favorites.indexOf(activityId)
    if (index >= 0) {
      state.favorites.splice(index, 1)
    } else {
      state.favorites.push(activityId)
    }
  }

  function addReview(activityId, payload) {
    const activity = state.activities.find((item) => item.id === activityId)
    if (!activity) return { ok: false, message: '活动不存在' }

    const meta = getActivityMeta(activity)
    if (!meta.isEnded) return { ok: false, message: '活动结束后才能评价' }

    state.reviews.push(createReview(activityId, payload))
    return { ok: true, message: '评价已提交' }
  }

  function checkInRegistration(activityId, registrationId, status) {
    const activity = state.activities.find((item) => item.id === activityId)
    if (!activity) return { ok: false, message: '活动不存在' }

    if (!isWithinCheckinWindow(activity.meetupTime)) {
      return { ok: false, message: '不在签到时间范围内（集合时间前后1小时内）' }
    }

    const registration = state.registrations.find((item) => item.id === registrationId)
    if (!registration) return { ok: false, message: '报名记录不存在' }

    if (registration.checkinStatus) {
      return { ok: false, message: `${registration.name} 已签到（${registration.checkinStatus}），请勿重复操作` }
    }

    registration.checkinStatus = status
    registration.checkedInAt = status === '缺席' ? null : new Date().toISOString()
    return { ok: true, message: `${registration.name} 签到成功：${status}` }
  }

  function updateCheckinStatus(activityId, registrationId, status) {
    const activity = state.activities.find((item) => item.id === activityId)
    if (!activity) return { ok: false, message: '活动不存在' }

    const registration = state.registrations.find((item) => item.id === registrationId)
    if (!registration) return { ok: false, message: '报名记录不存在' }

    registration.checkinStatus = status || null
    registration.checkedInAt = status && status !== '缺席' ? new Date().toISOString() : null
    return { ok: true, message: `已更新 ${registration.name} 的签到状态` }
  }

  return {
    state,
    registrationsByActivity,
    reviewsByActivity,
    rankedActivities,
    myJoinedActivities,
    addActivity,
    updateActivityStatus,
    addRegistration,
    toggleFavorite,
    addReview,
    getActivityMeta,
    getReviews,
    getCheckinStats,
    checkInRegistration,
    updateCheckinStatus,
  }
}
