import {NextRequest,NextResponse} from 'next/server'
import {db} from '@/lib/db'
import {requireRole} from '@/lib/api-auth'
import {createDiscoverSlug,discoverProfileInputSchema,isDiscoverSchemaUnavailable,publicationIssues} from '@/lib/discover-profile'
async function authorized(req:NextRequest){const{session,response}=await requireRole(req,['OWNER','MANAGER']);if(response)return{session:null,response};if(session!.identity!=='business')return{session:null,response:NextResponse.json({error:'Business access is required.'},{status:403})};return{session,response:null}}
export async function GET(req:NextRequest){
 const{session,response}=await authorized(req);if(response)return response
 try{const[business,profile]=await Promise.all([db.business.findUnique({where:{id:session!.businessId},select:{name:true,type:true,logoUrl:true,onboardingComplete:true}}),db.discoverProfile.findUnique({where:{businessId:session!.businessId}})]);if(!business)return NextResponse.json({error:'Business not found.'},{status:404});return NextResponse.json({business:{name:business.name,type:business.type,logoUrl:business.logoUrl},profile})}catch(error){if(isDiscoverSchemaUnavailable(error))return NextResponse.json({error:'HostPro Discover is not activated in this environment yet.'},{status:503,headers:{'Cache-Control':'no-store'}});console.error('[discover] Profile read failed:',error);return NextResponse.json({error:'Unable to load your public profile.'},{status:500})}
}
export async function PUT(req:NextRequest){
 const{session,response}=await authorized(req);if(response)return response
 const body=await req.json().catch(()=>null),parsed=discoverProfileInputSchema.safeParse(body)
 if(!parsed.success)return NextResponse.json({error:'Check the public listing fields and try again.',details:parsed.error.issues},{status:400})
 const data=parsed.data
 if(data.isPublished){const issues=publicationIssues(data);if(issues.length)return NextResponse.json({error:'Your listing needs a few more details before publishing.',issues},{status:400})}
 try{
  const business=await db.business.findUnique({where:{id:session!.businessId},select:{id:true,name:true,venueCode:true,onboardingComplete:true}})
  if(!business||!business.onboardingComplete)return NextResponse.json({error:'Complete business setup before creating a public listing.'},{status:409})
  const current=await db.discoverProfile.findUnique({where:{businessId:business.id}})
  const values={slug:current?.slug??createDiscoverSlug(business.name,business.venueCode,business.id),headline:data.headline,description:data.description,city:data.city,region:data.region??null,country:data.country,publicAddress:data.publicAddress??null,coverImageUrl:data.coverImageUrl??null,galleryUrls:data.galleryUrls,categories:data.categories,amenities:data.amenities,websiteUrl:data.websiteUrl??null,bookingUrl:data.bookingUrl??null,contactPhone:data.contactPhone??null,priceLevel:data.priceLevel??null,isPublished:data.isPublished,publishedAt:data.isPublished?(current?.publishedAt??new Date()):null}
  const profile=current?await db.discoverProfile.update({where:{businessId:business.id},data:values}):await db.discoverProfile.create({data:{...values,businessId:business.id}})
  return NextResponse.json({profile})
 }catch(error){if(isDiscoverSchemaUnavailable(error))return NextResponse.json({error:'HostPro Discover is not activated in this environment yet.'},{status:503,headers:{'Cache-Control':'no-store'}});if(error&&typeof error==='object'&&'code'in error&&error.code==='P2002')return NextResponse.json({error:'That public venue address is already in use.'},{status:409});console.error('[discover] Profile write failed:',error);return NextResponse.json({error:'Unable to save your public profile.'},{status:500})}
}
