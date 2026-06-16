<script setup>
import { computed, reactive, inject } from 'vue'
import { formatDateTime } from '../utils/date'
import { checkinStatuses } from '../services/activityStore'

const props = defineProps({
  activity: { type: Object, required: true },
  meta: { type: Object, required: true },
  registrations: { type: Array, default: () => [] },
  reviews: { type: Array, default: () => [] },
})

const emit = defineEmits(['join', 'favorite', 'review', 'status', 'checkin', 'update-checkin', 'checkin-feedback'])

const state = inject('boardState')

const isOrganizer = computed(() => {
  if (!state || !state.profile) return false
  const profileName = state.profile.name.trim().toLowerCase()
  const organizerName = props.activity.organizer.trim().toLowerCase()
  return profileName && profileName === organizerName
})

const canCheckin = computed(() => props.meta.canCheckin && isOrganizer.value)

const joinForm = reactive({
  name: '',
  contact: '',
  note: '',
})

const reviewForm = reactive({
  activityRating: 5,
  organizerRating: 5,
  content: '',
})

const canJoin = computed(() => {
  return props.activity.status === '招募中' && !props.meta.isFull && !props.meta.isEnded && !props.meta.isDeadlinePast
})

const canReview = computed(() => props.meta.isEnded)

function submitJoin() {
  emit('join', props.activity.id, { ...joinForm })
  Object.assign(joinForm, { name: '', contact: '', note: '' })
}

function submitReview() {
  emit('review', props.activity.id, { ...reviewForm })
  Object.assign(reviewForm, { activityRating: 5, organizerRating: 5, content: '' })
}

function handleCheckin(registrationId, status) {
  emit('checkin', props.activity.id, registrationId, status)
}

function handleUpdateCheckin(registrationId, status) {
  emit('update-checkin', props.activity.id, registrationId, status)
}

function handleDuplicateCheckin(registration) {
  emit('checkin-feedback', `${registration.name} 已完成签到（${registration.checkinStatus}），不可重复操作`)
}

function getCheckinTagClass(status) {
  if (!status) return 'checkin-tag pending'
  if (status === '已到') return 'checkin-tag arrived'
  if (status === '迟到') return 'checkin-tag late'
  if (status === '缺席') return 'checkin-tag absent'
  return 'checkin-tag'
}
</script>

<template>
  <article class="activity-card">
    <img v-if="activity.photo" class="activity-photo" :src="activity.photo" alt="活动照片" />
    <div class="card-main">
      <div class="card-topline">
        <span class="tag">{{ activity.type }}</span>
        <button class="ghost icon-text" type="button" @click="emit('favorite', activity.id)">
          {{ meta.isFavorite ? '★ 已收藏' : '☆ 收藏' }}
        </button>
      </div>

      <h3>{{ activity.title }}</h3>

      <div class="meta-grid">
        <span>{{ activity.location }}</span>
        <span>{{ formatDateTime(activity.meetupTime) }}</span>
        <span>{{ activity.feeType }} · {{ activity.feeNote }}</span>
        <span>截止 {{ formatDateTime(activity.signupDeadline) }}</span>
      </div>

      <div class="status-row">
        <strong :class="['status', activity.status]">{{ activity.status }}</strong>
        <span>发起人：{{ activity.organizer }}</span>
        <span>评分：{{ meta.rating || '暂无' }}</span>
      </div>

      <div class="progress-wrap">
        <div class="progress-info">
          <span>{{ meta.joined }}/{{ activity.capacity }} 人</span>
          <span>{{ meta.progress }}%</span>
        </div>
        <div class="progress-bar">
          <i :style="{ width: `${meta.progress}%` }"></i>
        </div>
      </div>

      <div class="card-actions">
        <select :value="activity.status" @change="emit('status', activity.id, $event.target.value)">
          <option>招募中</option>
          <option>已满员</option>
          <option>已结束</option>
        </select>
      </div>

      <details class="detail-box">
        <summary>详情、报名与评价</summary>

        <div class="detail-grid">
          <form class="mini-form" @submit.prevent="submitJoin">
            <h4>报名</h4>
            <input v-model.trim="joinForm.name" required placeholder="姓名/昵称" :disabled="!canJoin" />
            <input v-model.trim="joinForm.contact" required placeholder="联系方式" :disabled="!canJoin" />
            <textarea v-model.trim="joinForm.note" placeholder="备注（可选）" :disabled="!canJoin"></textarea>
            <button class="primary" type="submit" :disabled="!canJoin">提交报名</button>
            <small v-if="!canJoin">当前活动不可报名</small>
          </form>

          <form class="mini-form" @submit.prevent="submitReview">
            <h4>评价</h4>
            <label>
              活动评分
              <input v-model.number="reviewForm.activityRating" min="1" max="5" type="number" :disabled="!canReview" />
            </label>
            <label>
              发起人评分
              <input v-model.number="reviewForm.organizerRating" min="1" max="5" type="number" :disabled="!canReview" />
            </label>
            <textarea v-model.trim="reviewForm.content" required placeholder="文字评价" :disabled="!canReview"></textarea>
            <button class="secondary" type="submit" :disabled="!canReview">提交评价</button>
            <small v-if="!canReview">活动结束后可评价</small>
          </form>
        </div>

        <div class="list-block">
          <div class="list-block-header">
            <h4>报名名单</h4>
            <div v-if="meta.checkinStats && meta.checkinStats.total > 0" class="checkin-summary">
              <span class="checkin-rate arrived">到场 {{ meta.checkinStats.attendanceRate }}%</span>
              <span class="checkin-rate absent">缺席 {{ meta.checkinStats.absentRate }}%</span>
            </div>
          </div>
          <p v-if="!registrations.length" class="empty">暂无报名</p>
          <ul v-else class="registration-list">
            <li v-for="item in registrations" :key="item.id" class="registration-item">
              <div class="reg-info">
                <div class="reg-main">
                  <strong>{{ item.name }}</strong>
                  <span
                    :class="getCheckinTagClass(item.checkinStatus)"
                    :title="item.checkinStatus ? '点击查看' : ''"
                    @click="item.checkinStatus && canCheckin && handleDuplicateCheckin(item)"
                  >
                    {{ item.checkinStatus || '未签到' }}
                  </span>
                </div>
                <span class="reg-contact">{{ item.contact }}</span>
                <em v-if="item.note" class="reg-note">{{ item.note }}</em>
              </div>
              <div v-if="canCheckin" class="checkin-actions">
                <template v-if="!item.checkinStatus">
                  <button class="checkin-btn arrived" type="button" @click="handleCheckin(item.id, '已到')">已到</button>
                  <button class="checkin-btn late" type="button" @click="handleCheckin(item.id, '迟到')">迟到</button>
                  <button class="checkin-btn absent" type="button" @click="handleCheckin(item.id, '缺席')">缺席</button>
                </template>
                <template v-else>
                  <button class="checkin-btn disabled" type="button" @click="handleDuplicateCheckin(item)">
                    已完成签到
                  </button>
                </template>
              </div>
            </li>
          </ul>
          <p v-if="canCheckin" class="checkin-tip">
            📍 签到中：集合时间前后 1 小时内可进行签到核销
          </p>
        </div>

        <div class="list-block">
          <h4>评价</h4>
          <p v-if="!reviews.length" class="empty">暂无评价</p>
          <ul v-else>
            <li v-for="item in reviews" :key="item.id">
              <strong>活动 {{ item.activityRating }} 星 · 发起人 {{ item.organizerRating }} 星</strong>
              <span>{{ item.content }}</span>
            </li>
          </ul>
        </div>
      </details>
    </div>
  </article>
</template>
