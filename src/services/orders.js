import http from './http'

const normalizeOrder = (order = {}) => {
  const amountValue = Number(order?.amount)
  const flpValue = order?.flpAmount == null ? null : Number(order.flpAmount)
  return {
    ...order,
    amount: Number.isFinite(amountValue) ? amountValue : 0,
    flpAmount: Number.isFinite(flpValue) ? flpValue : null,
  }
}

export const fetchOrders = async ({ page = 1, size = 10, number = '' } = {}) => {
  const params = {
    page: Math.max(page - 1, 0),
    size,
    number: number.trim() || undefined,
  }

  const { data } = await http.get('/orders', { params })
  const payload = data?.data || {}

  return {
    content: Array.isArray(payload.content)
      ? payload.content.map((item) => normalizeOrder(item))
      : [],
    page: typeof payload.page === 'number' ? payload.page + 1 : page,
    size: payload.size || size,
    totalElements: payload.totalElements || 0,
    totalPages: payload.totalPages || 0,
  }
}

export const checkVirtualBill = async (orderId) => {
  const { data } = await http.post('/payments/virtual/admin/bill/' + encodeURIComponent(orderId))
  return data.data
}

export const fetchOrderByReference = async (referenceId) => {
  if (!referenceId) {
    throw new Error('referenceId is required')
  }

  const { data } = await http.get(`/orders/reference/${referenceId}`)
  const payload = data?.data

  return payload ? normalizeOrder(payload) : null
}

export default {
  fetchOrders,
  fetchOrderByReference,
}
