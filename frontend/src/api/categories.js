// 카테고리 API (swagger: /categories). 주소는 client.js만 알고 여기서는 경로만 쓴다
import { get, post, patch, del } from './client.js';

export const listCategories = () => get('/categories');
export const createCategory = (name) => post('/categories', { name });
export const renameCategory = (id, name) => patch(`/categories/${id}`, { name });
export const deleteCategory = (id) => del(`/categories/${id}`);
