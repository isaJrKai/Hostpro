import {NextRequest,NextResponse} from 'next/server'
import {db} from '@/lib/db'
import {checkRateLimit,formatRateLimitRetryAfter,getClientIp} from '@/lib/rate-limit'
import type {Prisma} from '@prisma/client'
import {isDiscoverSchemaUnavailable} from '@/lib/discover-profile'
const select={slug:true,headline:true,description:true,city:true,region:true,country:true,publicAddress:true,coverImageUrl:true,galleryUrls:true,categories:true,amenities:true,websiteUrl:true,bookingUrl:true,contactPhone:true,priceLevel:true,publishedAt:true,business:{select:{name:true,type:true,venueCode:true,logoUrl:true}}} satisfies Prisma.DiscoverProfileSelect
export async function GET(request:NextRequest,{params}:{params:Promise<{slug:string}>}){
 const ip=getClientIp(request)
 if(!(await checkRateLimit(`discover:detail:${ip}`,120,900000)))return NextResponse.json({error:'Too many discovery requests. Please try again shortly.'},{status:429,headers:{'Retry-After':String(formatRateLimitRetryAfter(900000))}})
 try{const{slug}=await params;const p=await db.discoverProfile.findFirst({where:{slug:slug.trim().toLowerCase(),isPublished:true,business:{is:{onboardingComplete:true}}},select});if(!p)return NextResponse.json({error:'Venue not found.'},{status:404});const{business,...listing}=p;return NextResponse.json({...listing,name:business.name,type:business.type,venueCode:business.venueCode,logoUrl:business.logoUrl},{headers:{'Cache-Control':'public, s-maxage=60, stale-while-revalidate=300'}})}catch(error){if(isDiscoverSchemaUnavailable(error))return NextResponse.json({error:'HostPro Discover is not activated in this environment yet.'},{status:503,headers:{'Cache-Control':'no-store'}});console.error('[discover] Detail query failed:',error);return NextResponse.json({error:'Unable to load this venue right now.'},{status:500})}
}
