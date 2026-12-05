import {expect,test} from 'bun:test'
import {createDiscoverSlug,discoverProfileInputSchema,isDiscoverSchemaUnavailable,publicationIssues} from './discover-profile'
test('creates readable venue-specific slugs',()=>{expect(createDiscoverSlug('Café Lake View & Suites','A2BC34','business-id')).toBe('cafe-lake-view-suites-a2bc34');expect(createDiscoverSlug('!!!','','business-12345678')).toBe('venue-12345678')})
test('rejects non-HTTPS external links',()=>{const r=discoverProfileInputSchema.safeParse({headline:'A welcoming place',description:'A thoughtful hospitality venue for guests and neighbours.',city:'Kampala',categories:['Restaurant'],websiteUrl:'javascript:alert(1)'});expect(r.success).toBe(false)})
test('normalizes empty optionals and duplicate categories',()=>{const p=discoverProfileInputSchema.parse({headline:'A welcoming place',description:'A thoughtful hospitality venue for guests and neighbours.',city:'Kampala',categories:['Restaurant','restaurant'],coverImageUrl:'',contactPhone:''});expect(p.coverImageUrl).toBe(null);expect(p.contactPhone).toBe(null);expect(p.categories).toEqual(['Restaurant'])})
test('requires complete information to publish',()=>{const p=discoverProfileInputSchema.parse({isPublished:true});expect(publicationIssues(p)).toHaveLength(4);const ready=discoverProfileInputSchema.parse({headline:'A calm place to dine and unwind',description:'A welcoming hospitality venue with thoughtful service and a considered guest experience.',city:'Kampala',categories:['Restaurant'],isPublished:true});expect(publicationIssues(ready)).toEqual([])})
test('rejects client-supplied tenant identity and slug',()=>{expect(discoverProfileInputSchema.safeParse({city:'Kampala',businessId:'other',slug:'forged'}).success).toBe(false)})

test('identifies a database that has not received the Discover migration', () => {
  expect(isDiscoverSchemaUnavailable({ code: 'P2021' })).toBe(true)
  expect(isDiscoverSchemaUnavailable({ code: 'P2002' })).toBe(false)
  expect(isDiscoverSchemaUnavailable(new Error('database unavailable'))).toBe(false)
})
