import { z } from 'zod/v4'
const optionalText=z.preprocess(v=>typeof v==='string'&&v.trim()===''?null:v,z.string().trim().max(500).nullable().optional())
const optionalHttpsUrl=z.preprocess(v=>typeof v==='string'&&v.trim()===''?null:v,z.string().trim().url().max(500).refine(v=>{try{return new URL(v).protocol==='https:'}catch{return false}},'Use a secure HTTPS URL.').nullable().optional())
const httpsUrlArray=z.array(z.string().trim().url().max(500).refine(v=>{try{return new URL(v).protocol==='https:'}catch{return false}},'Gallery images must use HTTPS.')).max(8).default([])
const tagList=z.array(z.string().trim().min(1).max(60)).max(12).default([]).transform(values=>values.filter((value,index)=>values.findIndex(candidate=>candidate.toLocaleLowerCase()===value.toLocaleLowerCase())===index))
export const discoverProfileInputSchema=z.object({
 headline:z.string().trim().max(120).default(''),description:z.string().trim().max(2000).default(''),
 city:z.string().trim().max(100).default(''),region:optionalText,country:z.string().trim().min(2).max(80).default('Uganda'),
 publicAddress:optionalText,coverImageUrl:optionalHttpsUrl,galleryUrls:httpsUrlArray,categories:tagList,amenities:tagList,
 websiteUrl:optionalHttpsUrl,bookingUrl:optionalHttpsUrl,contactPhone:optionalText,
 priceLevel:z.enum(['BUDGET','MODERATE','UPSCALE','LUXURY']).nullable().default(null),isPublished:z.boolean().default(false),
}).strict()
export type DiscoverProfileInput=z.infer<typeof discoverProfileInputSchema>
export function createDiscoverSlug(name:string,venueCode:string,fallbackId:string):string{
 const base=name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,64)||'venue'
 const suffix=(venueCode||fallbackId.slice(-8)||'venue').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,12)||'venue'
 return `${base}-${suffix}`
}
export function publicationIssues(p:DiscoverProfileInput):string[]{
 const issues:string[]=[]
 if(p.headline.length<8)issues.push('Add a clear headline of at least 8 characters.')
 if(p.description.length<40)issues.push('Add a description of at least 40 characters.')
 if(p.city.length<2)issues.push('Add the city where guests can find you.')
 if(p.country.length<2)issues.push('Add the country where the venue is located.')
 if(p.categories.length===0)issues.push('Choose at least one hospitality category.')
 return issues
}

export function isDiscoverSchemaUnavailable(error: unknown): boolean {
  return error !== null
    && typeof error === 'object'
    && 'code' in error
    && error.code === 'P2021'
}
