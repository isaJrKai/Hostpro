import {NextRequest,NextResponse} from 'next/server'
import {z} from 'zod/v4'
import {db} from '@/lib/db'
import {checkRateLimit,formatRateLimitRetryAfter,getClientIp} from '@/lib/rate-limit'
import type {Prisma} from '@prisma/client'
import {isDiscoverSchemaUnavailable} from '@/lib/discover-profile'
const filterSchema=z.enum(['HOTEL','RESTAURANT','BAR'])
const select={slug:true,headline:true,description:true,city:true,region:true,country:true,publicAddress:true,coverImageUrl:true,categories:true,amenities:true,websiteUrl:true,bookingUrl:true,contactPhone:true,priceLevel:true,publishedAt:true,business:{select:{name:true,type:true,logoUrl:true}}} satisfies Prisma.DiscoverProfileSelect
type Selected=Prisma.DiscoverProfileGetPayload<{select:typeof select}>
function publicListing(p:Selected){const{business,...data}=p;return{...data,name:business.name,type:business.type,logoUrl:business.logoUrl}}
export async function GET(request:NextRequest){
 const ip=getClientIp(request)
 if(!(await checkRateLimit(`discover:list:${ip}`,120,900000)))return NextResponse.json({error:'Too many discovery requests. Please try again shortly.'},{status:429,headers:{'Retry-After':String(formatRateLimitRetryAfter(900000))}})
 try{
  const params=request.nextUrl.searchParams,q=(params.get('q')||'').trim().slice(0,80),city=(params.get('city')||'').trim().slice(0,80),raw=(params.get('type')||'').trim().toUpperCase()
  const type=raw?filterSchema.safeParse(raw):null
  if(raw&&!type?.success)return NextResponse.json({error:'Choose a valid venue category.'},{status:400})
  const page=Math.max(1,Math.min(500,Number.parseInt(params.get('page')||'1',10)||1)),limit=Math.max(1,Math.min(24,Number.parseInt(params.get('limit')||'12',10)||12))
  const matching=type?.success?({HOTEL:['HOTEL','HOTEL_RESTAURANT','HOTEL_RESTAURANT_BAR'],RESTAURANT:['RESTAURANT','HOTEL_RESTAURANT','HOTEL_RESTAURANT_BAR'],BAR:['BAR','HOTEL_RESTAURANT_BAR']} as Record<string,string[]>)[type.data]:undefined
  const and:Prisma.DiscoverProfileWhereInput[]=[{business:{is:{onboardingComplete:true,...(matching?{type:{in:matching}}:{})}}}]
  if(city)and.push({city:{contains:city,mode:'insensitive'}})
  if(q)and.push({OR:[{headline:{contains:q,mode:'insensitive'}},{description:{contains:q,mode:'insensitive'}},{city:{contains:q,mode:'insensitive'}},{region:{contains:q,mode:'insensitive'}},{business:{is:{name:{contains:q,mode:'insensitive'}}}}]})
  const where:Prisma.DiscoverProfileWhereInput={isPublished:true,AND:and}
  const[records,total]=await Promise.all([db.discoverProfile.findMany({where,select,orderBy:[{publishedAt:'desc'},{updatedAt:'desc'}],skip:(page-1)*limit,take:limit}),db.discoverProfile.count({where})])
  return NextResponse.json({items:records.map(publicListing),total,page,limit,totalPages:Math.ceil(total/limit)},{headers:{'Cache-Control':'public, s-maxage=60, stale-while-revalidate=300'}})
 }catch(error){if(isDiscoverSchemaUnavailable(error))return NextResponse.json({error:'HostPro Discover is not activated in this environment yet.'},{status:503,headers:{'Cache-Control':'no-store'}});console.error('[discover] Listing query failed:',error);return NextResponse.json({error:'Unable to load venues right now.'},{status:500})}
}
