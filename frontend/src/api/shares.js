// 공유 요청·공유 API (swagger: /share-requests, /shares)
import { get, post, put } from './client.js';

export const listShareRequests = (role) => get('/share-requests', { role }); // 'sent' | 'received'
export const createShareRequest = (ownerEmail, reason) => post('/share-requests', { ownerEmail, reason });
export const approveShareRequest = (id, categoryIds) => post(`/share-requests/${id}/approve`, { categoryIds });
export const rejectShareRequest = (id) => post(`/share-requests/${id}/reject`);
export const withdrawShareRequest = (id) => post(`/share-requests/${id}/withdraw`);

export const listShares = (role) => get('/shares', { role }); // 'owner' | 'requester'
export const cancelShare = (id) => post(`/shares/${id}/cancel`); // 요청자
export const stopShare = (id) => post(`/shares/${id}/stop`); // 소유자
export const replaceSharedCategories = (id, categoryIds) => put(`/shares/${id}/categories`, { categoryIds });
