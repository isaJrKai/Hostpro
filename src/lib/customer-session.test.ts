import { expect, test } from 'bun:test'
import { useCustomerSession } from '../store/customer-session'

test('switching to a different venue clears the previous guest cart and table context', () => {
  const store = useCustomerSession.getState()
  store.reset()
  store.setVenue({ id:'venue-a', name:'Venue A', type:'RESTAURANT', code:'AAAA22', currency:'UGX', logoUrl:null, address:null, phone:null })
  store.addToCart({ menuItemId:'menu-a', name:'Item from A', price:12000, image:null })
  store.setTable('table-a','Table 1')
  useCustomerSession.getState().setVenue({ id:'venue-b', name:'Venue B', type:'HOTEL', code:'BBBB22', currency:'UGX', logoUrl:null, address:null, phone:null })
  const next = useCustomerSession.getState()
  expect(next.venue?.code).toBe('BBBB22')
  expect(next.cart).toEqual([])
  expect(next.tableId).toBe(null)
  expect(next.tableName).toBe(null)
  expect(next.currentOrder).toBe(null)
  store.reset()
})
