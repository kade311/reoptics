import type { Queryable } from './db.ts'

const VARIANTS = `
  coalesce((select json_agg(json_build_object(
    'id', v.id, 'name', v.name, 'color', v.color, 'color2', v.color2, 'pattern', v.pattern,
    'tint', v.tint, 'stock', v.stock, 'mediaId', v.media_id) order by v.sort, v.id)
    from variants v where v.product_id = p.id), '[]'::json) as variants`

const PRODUCT = `p.id, p.slug, p.name, p.brand, p.category, p.gender, p.shape, p.material,
  p.lens_width as "lensWidth", p.bridge, p.temple, p.price, p.old_price as "oldPrice",
  p.description, p.attrs, p.featured, p.active, p.created_at as "createdAt", ${VARIANTS}`

export const listProducts = (q: Queryable, all = false) =>
  q.query(`select ${PRODUCT} from products p ${all ? '' : 'where p.active'} order by p.featured desc, p.id`)

export const getProduct = async (q: Queryable, id: number) =>
  (await q.query(`select ${PRODUCT} from products p where p.id = $1`, [id]))[0]

export const listServices = (q: Queryable, all = false) =>
  q.query(`select id, slug, name, summary, description, duration, price, bookable, active, sort
    from services ${all ? '' : 'where active'} order by sort, id`)
