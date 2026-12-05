import { randomBytes } from 'crypto'
import { NextRequest } from 'next/server'
import { expect, test } from 'bun:test'
import { db } from './db'
import { createBusinessSession } from './auth'
import { GET as listDiscover } from '../app/api/discover/route'
import { GET as getDiscoverProfile } from '../app/api/discover/profile/route'
import { GET as getDiscoverDetail } from '../app/api/discover/[slug]/route'
import { PUT as saveDiscoverProfile } from '../app/api/discover/profile/route'
const databaseTest=process.env.DATABASE_URL?test:test.skip

databaseTest('Discover exposes only published profiles and scopes management to the active business',async()=>{
 const suffix=randomBytes(8).toString('hex'),orgIds:string[]=[],businessIds:string[]=[],userIds:string[]=[]
 try{
  const orgA=await db.organization.create({data:{name:'Discover Tenant A '+suffix}})
  const orgB=await db.organization.create({data:{name:'Discover Tenant B '+suffix}})
  orgIds.push(orgA.id,orgB.id)
  const businessA=await db.business.create({data:{organizationId:orgA.id,name:'Discover Public Cafe '+suffix,type:'RESTAURANT',venueCode:'A'+suffix.slice(0,5).toUpperCase(),onboardingComplete:true}})
  const businessB=await db.business.create({data:{organizationId:orgB.id,name:'Discover Private Hotel '+suffix,type:'HOTEL',venueCode:'B'+suffix.slice(0,5).toUpperCase(),onboardingComplete:true}})
  businessIds.push(businessA.id,businessB.id)
  const userA=await db.user.create({data:{email:'discover-a-'+suffix+'@example.invalid',passwordHash:'test-only',name:'Discover Owner A',role:'OWNER',businessId:businessA.id,businessMemberships:{create:{businessId:businessA.id,role:'OWNER',isActive:true}}}})
  const userB=await db.user.create({data:{email:'discover-b-'+suffix+'@example.invalid',passwordHash:'test-only',name:'Discover Owner B',role:'OWNER',businessId:businessB.id,businessMemberships:{create:{businessId:businessB.id,role:'OWNER',isActive:true}}}})
  userIds.push(userA.id,userB.id)
  const sessionA=await createBusinessSession({id:userA.id,role:'OWNER',name:userA.name,businessId:businessA.id})
  const sessionB=await createBusinessSession({id:userB.id,role:'OWNER',name:userB.name,businessId:businessB.id})
  const headersA={authorization:'Bearer '+sessionA.token,'cf-connecting-ip':'discover-a-'+suffix}
  const headersB={authorization:'Bearer '+sessionB.token,'cf-connecting-ip':'discover-b-'+suffix}
  const publicProfile=await db.discoverProfile.create({data:{businessId:businessA.id,slug:'discover-public-'+suffix,headline:'A welcoming cafe for every day',description:'A neighbourhood cafe serving considered food and warm hospitality.',city:'Kampala',categories:['Cafe','Restaurant'],isPublished:true,publishedAt:new Date()}})
  const privateProfile=await db.discoverProfile.create({data:{businessId:businessB.id,slug:'discover-private-'+suffix,headline:'Private hotel draft',description:'This profile has not been approved for public discovery.',city:'Entebbe',categories:['Hotel'],isPublished:false}})
  const listResponse=await listDiscover(new NextRequest('http://localhost/api/discover?q='+encodeURIComponent(suffix),{headers:{'cf-connecting-ip':'discover-list-'+suffix}}))
  expect(listResponse.status).toBe(200)
  const listBody=await listResponse.json()
  expect(listBody.items.map((item:{slug:string})=>item.slug)).toContain(publicProfile.slug)
  expect(listBody.items.map((item:{slug:string})=>item.slug)).not.toContain(privateProfile.slug)
  const detailResponse=await getDiscoverDetail(new NextRequest('http://localhost/api/discover/'+privateProfile.slug,{headers:{'cf-connecting-ip':'discover-detail-'+suffix}}),{params:Promise.resolve({slug:privateProfile.slug})})
  expect(detailResponse.status).toBe(404)
  const ownerA=await getDiscoverProfile(new NextRequest('http://localhost/api/discover/profile',{headers:headersA}))
  const ownerB=await getDiscoverProfile(new NextRequest('http://localhost/api/discover/profile',{headers:headersB}))
  expect(ownerA.status).toBe(200);expect(ownerB.status).toBe(200)
  expect((await ownerA.json()).profile.businessId).toBe(businessA.id)
  expect((await ownerB.json()).profile.businessId).toBe(businessB.id)
  const forged=await saveDiscoverProfile(new NextRequest('http://localhost/api/discover/profile',{method:'PUT',headers:{...headersA,'content-type':'application/json'},body:JSON.stringify({city:'Kampala',businessId:businessB.id,slug:privateProfile.slug})}))
  expect(forged.status).toBe(400)
  const unchanged=await db.discoverProfile.findUnique({where:{id:privateProfile.id}})
  expect(unchanged?.isPublished).toBe(false)
 }finally{
  if(businessIds.length)await db.session.deleteMany({where:{businessId:{in:businessIds}}})
  if(businessIds.length)await db.discoverProfile.deleteMany({where:{businessId:{in:businessIds}}})
  if(userIds.length)await db.user.deleteMany({where:{id:{in:userIds}}})
  if(businessIds.length)await db.business.deleteMany({where:{id:{in:businessIds}}})
  if(orgIds.length)await db.organization.deleteMany({where:{id:{in:orgIds}}})
 }
})
