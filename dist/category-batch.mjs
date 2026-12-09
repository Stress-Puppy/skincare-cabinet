import {categories} from './categories.mjs';
export function validateCategoryBatch(products, category) {
  if (!categories.includes(category)) throw new Error('请选择有效的产品分类。');
  if (!Array.isArray(products) || !products.length) throw new Error('请先勾选要分类的产品。');
  const ids=new Set();
  return products.map(p=>{
    if (!p || typeof p.id !== 'string' || !p.id.trim() || p.id.length>100 || ids.has(p.id)) throw new Error('所选产品编号无效或重复，请重新读取。');
    ids.add(p.id);return {...p};
  });
}
export function categoryUpdate(current, expected, category, nowISO) {
  if (!categories.includes(category)) throw new Error('请选择有效的产品分类。');
  if (!current || !expected || current.id!==expected.id || ['name','brand','volume','category'].some(k=>(current[k]??'')!==(expected[k]??''))) throw new Error('有产品已删除或分类发生变化，本次未更新任何产品。请重新读取后核对。');
  return current.category===category ? null : {...current,category,updatedAt:nowISO};
}
