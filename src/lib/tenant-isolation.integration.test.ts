import { randomBytes } from 'crypto'
import { NextRequest } from 'next/server'
import { expect, test } from 'bun:test'
import { db } from './db'
import { createBusinessSession, createStaffSession, validateSession, verifyPin } from './auth'
import { POST as createInventoryItem } from '../app/api/inventory/items/route'
import { PUT as updateInventoryItem } from '../app/api/inventory/items/[id]/route'
import { POST as createStockMovement } from '../app/api/inventory/stock/movement/route'
import { POST as createStockCount } from '../app/api/inventory/stock/count/route'
import { PUT as updateStockCountLines } from '../app/api/inventory/stock/count/[id]/lines/route'
import { POST as switchVenue } from '../app/api/venues/switch/route'
import { PUT as setStaffPin } from '../app/api/staff/set-pin/route'
import { POST as stampLoyalty } from '../app/api/loyalty/route'
import { PUT as updateOrderDetails, DELETE as deleteOrder } from '../app/api/orders/[id]/route'
import { PUT as updateOrderStatus } from '../app/api/orders/[id]/status/route'

const databaseTest = process.env.DATABASE_URL ? test : test.skip

databaseTest('inventory and stock-count writes reject references owned by another venue', async () => {
  const suffix = randomBytes(8).toString('hex')
  const createdBusinessIds: string[] = []
  const createdOrganizationIds: string[] = []
  const createdUserIds: string[] = []

  try {
    const organizationA = await db.organization.create({ data: { name: 'Tenant Test A ' + suffix } })
    const organizationB = await db.organization.create({ data: { name: 'Tenant Test B ' + suffix } })
    createdOrganizationIds.push(organizationA.id, organizationB.id)

    const businessA = await db.business.create({
      data: {
        organizationId: organizationA.id,
        name: 'Tenant Test Venue A',
        type: 'RESTAURANT',
        venueCode: 'A' + suffix.slice(0, 5).toUpperCase(),
        onboardingComplete: true,
      },
    })
    const businessB = await db.business.create({
      data: {
        organizationId: organizationB.id,
        name: 'Tenant Test Venue B',
        type: 'RESTAURANT',
        venueCode: 'B' + suffix.slice(0, 5).toUpperCase(),
        onboardingComplete: true,
      },
    })
    createdBusinessIds.push(businessA.id, businessB.id)

    const user = await db.user.create({
      data: {
        email: 'tenant-test-' + suffix + '@example.invalid',
        passwordHash: 'test-only-not-a-real-password-hash',
        name: 'Tenant Test Owner',
        role: 'OWNER',
        businessId: businessA.id,
        businessMemberships: {
          create: { businessId: businessA.id, role: 'OWNER', isActive: true },
        },
      },
    })
    createdUserIds.push(user.id)
    const session = await createBusinessSession({
      id: user.id,
      role: 'OWNER',
      name: user.name,
      businessId: businessA.id,
    })
    const headers = {
      authorization: 'Bearer ' + session.token,
      'content-type': 'application/json',
    }

    const foreignCategory = await db.inventoryCategory.create({
      data: { businessId: businessB.id, name: 'Foreign Category' },
    })
    const foreignUnit = await db.inventoryUnit.create({
      data: { businessId: businessB.id, name: 'Foreign Unit', abbreviation: 'fu-' + suffix.slice(0, 5) },
    })
    const foreignSupplier = await db.supplier.create({
      data: { businessId: businessB.id, name: 'Foreign Supplier' },
    })
    const localItem = await db.inventoryItem.create({
      data: { businessId: businessA.id, name: 'Local Test Item' },
    })
    const foreignItem = await db.inventoryItem.create({
      data: { businessId: businessB.id, name: 'Foreign Test Item' },
    })
    const localLocation = await db.location.create({
      data: { businessId: businessA.id, name: 'Local Test Store', isPrimary: true },
    })
    const foreignLocation = await db.location.create({
      data: { businessId: businessB.id, name: 'Foreign Test Store', isPrimary: true },
    })

    const createItemResponse = await createInventoryItem(new NextRequest('http://localhost/api/inventory/items', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Injected Item',
        categoryId: foreignCategory.id,
        unitId: foreignUnit.id,
        supplierId: foreignSupplier.id,
      }),
    }))
    expect(createItemResponse.status).toBe(400)

    const updateItemResponse = await updateInventoryItem(new NextRequest('http://localhost/api/inventory/items/' + localItem.id, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ supplierId: foreignSupplier.id }),
    }), { params: Promise.resolve({ id: localItem.id }) })
    expect(updateItemResponse.status).toBe(400)

    const foreignLocationMovement = await createStockMovement(new NextRequest('http://localhost/api/inventory/stock/movement', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        itemId: localItem.id,
        locationId: foreignLocation.id,
        type: 'RECEIPT',
        quantity: 1,
      }),
    }))
    expect(foreignLocationMovement.status).toBe(404)

    const foreignSupplierMovement = await createStockMovement(new NextRequest('http://localhost/api/inventory/stock/movement', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        itemId: localItem.id,
        locationId: localLocation.id,
        supplierId: foreignSupplier.id,
        type: 'RECEIPT',
        quantity: 1,
      }),
    }))
    expect(foreignSupplierMovement.status).toBe(404)

    const foreignLocationCount = await createStockCount(new NextRequest('http://localhost/api/inventory/stock/count', {
      method: 'POST',
      headers,
      body: JSON.stringify({ locationId: foreignLocation.id }),
    }))
    expect(foreignLocationCount.status).toBe(404)

    const localCount = await db.stockCount.create({
      data: { businessId: businessA.id, locationId: localLocation.id, status: 'IN_PROGRESS' },
    })
    const foreignCount = await db.stockCount.create({
      data: {
        businessId: businessB.id,
        locationId: foreignLocation.id,
        status: 'IN_PROGRESS',
        lines: {
          create: { itemId: foreignItem.id, systemQty: 5, countedQty: 0, variance: 0 },
        },
      },
      include: { lines: true },
    })
    const foreignLine = foreignCount.lines[0]

    const foreignLineUpdate = await updateStockCountLines(new NextRequest('http://localhost/api/inventory/stock/count/' + localCount.id + '/lines', {
      method: 'PUT',
      headers,
      body: JSON.stringify({ lines: [{ id: foreignLine.id, countedQty: 99 }] }),
    }), { params: Promise.resolve({ id: localCount.id }) })
    expect(foreignLineUpdate.status).toBe(404)

    const unchangedLine = await db.stockCountLine.findUnique({ where: { id: foreignLine.id } })
    expect(unchangedLine?.countedQty).toBe(0)
  } finally {
    if (createdBusinessIds.length) {
      await db.session.deleteMany({ where: { businessId: { in: createdBusinessIds } } })
      await db.stockCount.deleteMany({ where: { businessId: { in: createdBusinessIds } } })
      await db.stockMovement.deleteMany({ where: { businessId: { in: createdBusinessIds } } })
      await db.inventoryItem.deleteMany({ where: { businessId: { in: createdBusinessIds } } })
      await db.supplier.deleteMany({ where: { businessId: { in: createdBusinessIds } } })
      await db.inventoryCategory.deleteMany({ where: { businessId: { in: createdBusinessIds } } })
      await db.inventoryUnit.deleteMany({ where: { businessId: { in: createdBusinessIds } } })
      await db.location.deleteMany({ where: { businessId: { in: createdBusinessIds } } })
      await db.businessMembership.deleteMany({ where: { businessId: { in: createdBusinessIds } } })
    }
    if (createdUserIds.length) await db.user.deleteMany({ where: { id: { in: createdUserIds } } })
    if (createdBusinessIds.length) await db.business.deleteMany({ where: { id: { in: createdBusinessIds } } })
    if (createdOrganizationIds.length) await db.organization.deleteMany({ where: { id: { in: createdOrganizationIds } } })
  }
})


databaseTest('venue switching updates a hashed-token session and preserves membership boundaries', async () => {
  const suffix = randomBytes(8).toString('hex')
  let organizationId: string | null = null
  const businessIds: string[] = []
  let userId: string | null = null

  try {
    const organization = await db.organization.create({ data: { name: 'Venue Switch Test ' + suffix } })
    organizationId = organization.id
    const businessA = await db.business.create({
      data: {
        organizationId: organization.id,
        name: 'Switch Venue A',
        type: 'RESTAURANT',
        venueCode: 'C' + suffix.slice(0, 5).toUpperCase(),
        onboardingComplete: true,
      },
    })
    const businessB = await db.business.create({
      data: {
        organizationId: organization.id,
        name: 'Switch Venue B',
        type: 'RESTAURANT',
        venueCode: 'D' + suffix.slice(0, 5).toUpperCase(),
        onboardingComplete: true,
      },
    })
    businessIds.push(businessA.id, businessB.id)

    const user = await db.user.create({
      data: {
        email: 'venue-switch-' + suffix + '@example.invalid',
        passwordHash: 'test-only-not-a-real-password-hash',
        name: 'Venue Switch Owner',
        role: 'OWNER',
        businessId: businessA.id,
        businessMemberships: {
          create: [
            { businessId: businessA.id, role: 'OWNER', isActive: true },
            { businessId: businessB.id, role: 'MANAGER', isActive: true },
          ],
        },
      },
    })
    userId = user.id
    const session = await createBusinessSession({
      id: user.id,
      role: 'OWNER',
      name: user.name,
      businessId: businessA.id,
    })

    const response = await switchVenue(new NextRequest('http://localhost/api/venues/switch', {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + session.token,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ businessId: businessB.id }),
    }))
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.session.businessId).toBe(businessB.id)
    expect(body.session.role).toBe('MANAGER')
    const switchedSession = await validateSession(session.token)
    expect(switchedSession?.businessId).toBe(businessB.id)
    expect(switchedSession?.role).toBe('MANAGER')
  } finally {
    if (userId) await db.user.deleteMany({ where: { id: userId } })
    if (businessIds.length) await db.business.deleteMany({ where: { id: { in: businessIds } } })
    if (organizationId) await db.organization.deleteMany({ where: { id: organizationId } })
  }
})

databaseTest('resetting a staff PIN revokes the staff sessions and stores only a scrypt hash', async () => {
  const suffix = randomBytes(8).toString('hex')
  let organizationId: string | null = null
  let businessId: string | null = null
  let userId: string | null = null
  let staffId: string | null = null

  try {
    const organization = await db.organization.create({ data: { name: 'Staff PIN Test ' + suffix } })
    organizationId = organization.id
    const business = await db.business.create({
      data: {
        organizationId: organization.id,
        name: 'Staff PIN Venue',
        type: 'RESTAURANT',
        venueCode: 'E' + suffix.slice(0, 5).toUpperCase(),
        onboardingComplete: true,
      },
    })
    businessId = business.id
    const user = await db.user.create({
      data: {
        email: 'staff-pin-owner-' + suffix + '@example.invalid',
        passwordHash: 'test-only-not-a-real-password-hash',
        name: 'Staff PIN Owner',
        role: 'OWNER',
        businessId: business.id,
        businessMemberships: {
          create: { businessId: business.id, role: 'OWNER', isActive: true },
        },
      },
    })
    userId = user.id
    const operatorSession = await createBusinessSession({
      id: user.id,
      role: 'OWNER',
      name: user.name,
      businessId: business.id,
    })
    const staff = await db.staff.create({
      data: {
        name: 'PIN Reset Staff',
        role: 'SERVER',
        businessId: business.id,
        status: 'ACTIVE',
      },
    })
    staffId = staff.id
    const staffSession = await createStaffSession({
      id: staff.id,
      role: staff.role,
      name: staff.name,
      businessId: business.id,
    })

    const response = await setStaffPin(new NextRequest('http://localhost/api/staff/set-pin', {
      method: 'PUT',
      headers: {
        authorization: 'Bearer ' + operatorSession.token,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ staffId: staff.id, pin: '604281' }),
    }))
    expect(response.status).toBe(200)

    const stored = await db.staff.findFirst({
      where: { id: staff.id, businessId: business.id },
      select: { pinHash: true },
    })
    expect(typeof stored?.pinHash === 'string' && stored.pinHash.startsWith('scrypt')).toBe(true)
    expect(verifyPin('604281', stored?.pinHash ?? '')).toBe(true)
    expect(await validateSession(staffSession.token)).toBe(null)
  } finally {
    if (staffId) {
      await db.session.deleteMany({ where: { staffId } })
      await db.staff.deleteMany({ where: { id: staffId } })
    }
    if (userId) await db.user.deleteMany({ where: { id: userId } })
    if (businessId) await db.business.deleteMany({ where: { id: businessId } })
    if (organizationId) await db.organization.deleteMany({ where: { id: organizationId } })
  }
})


databaseTest('loyalty stamps require one completed paid order in the active venue and reject replay', async () => {
  const suffix = randomBytes(8).toString('hex')
  const organizationIds: string[] = []
  const businessIds: string[] = []
  const userIds: string[] = []
  let rateLimitPrefix: string | null = null

  try {
    const organizationA = await db.organization.create({ data: { name: 'Loyalty Test A ' + suffix } })
    const organizationB = await db.organization.create({ data: { name: 'Loyalty Test B ' + suffix } })
    organizationIds.push(organizationA.id, organizationB.id)

    const businessA = await db.business.create({
      data: {
        organizationId: organizationA.id,
        name: 'Loyalty Venue A',
        type: 'RESTAURANT',
        venueCode: 'F' + suffix.slice(0, 5).toUpperCase(),
        onboardingComplete: true,
      },
    })
    const businessB = await db.business.create({
      data: {
        organizationId: organizationB.id,
        name: 'Loyalty Venue B',
        type: 'RESTAURANT',
        venueCode: 'G' + suffix.slice(0, 5).toUpperCase(),
        onboardingComplete: true,
      },
    })
    businessIds.push(businessA.id, businessB.id)

    const user = await db.user.create({
      data: {
        email: 'loyalty-test-' + suffix + '@example.invalid',
        passwordHash: 'test-only-not-a-real-password-hash',
        name: 'Loyalty Test Owner',
        role: 'OWNER',
        businessId: businessA.id,
        businessMemberships: {
          create: { businessId: businessA.id, role: 'OWNER', isActive: true },
        },
      },
    })
    userIds.push(user.id)

    const session = await createBusinessSession({
      id: user.id,
      role: 'OWNER',
      name: user.name,
      businessId: businessA.id,
    })
    const headers = {
      authorization: 'Bearer ' + session.token,
      'content-type': 'application/json',
    }

    const rule = await db.loyaltyRule.create({
      data: {
        businessId: businessA.id,
        name: 'Paid order stamp',
        requiredStamps: 3,
        rewardItemName: 'Test reward',
        isActive: true,
      },
    })

    const paidOrder = await db.order.create({
      data: {
        businessId: businessA.id,
        orderNumber: 'LPA-' + suffix.slice(0, 8),
        type: 'DINE_IN',
        status: 'COMPLETED',
        totalAmount: 100,
        bill: {
          create: {
            billNumber: 'LPB-' + suffix.slice(0, 8),
            guestName: 'Test guest',
            businessId: businessA.id,
            paymentStatus: 'PAID',
            paidAt: new Date(),
          },
        },
      },
    })

    const unpaidOrder = await db.order.create({
      data: {
        businessId: businessA.id,
        orderNumber: 'LUA-' + suffix.slice(0, 8),
        type: 'DINE_IN',
        status: 'COMPLETED',
        totalAmount: 100,
        bill: {
          create: {
            billNumber: 'LUB-' + suffix.slice(0, 8),
            guestName: 'Test guest',
            businessId: businessA.id,
            paymentStatus: 'UNPAID',
          },
        },
      },
    })

    const paidPendingOrder = await db.order.create({
      data: {
        businessId: businessA.id,
        orderNumber: 'LPA-P-' + suffix.slice(0, 7),
        type: 'DINE_IN',
        status: 'CONFIRMED',
        totalAmount: 100,
        bill: {
          create: {
            billNumber: 'LPB-P-' + suffix.slice(0, 7),
            guestName: 'Test guest',
            businessId: businessA.id,
            paymentStatus: 'PAID',
            paidAt: new Date(),
          },
        },
      },
    })

    const foreignPaidOrder = await db.order.create({
      data: {
        businessId: businessB.id,
        orderNumber: 'LFA-' + suffix.slice(0, 8),
        type: 'DINE_IN',
        status: 'COMPLETED',
        totalAmount: 100,
        bill: {
          create: {
            billNumber: 'LFB-' + suffix.slice(0, 8),
            guestName: 'Test guest',
            businessId: businessB.id,
            paymentStatus: 'PAID',
            paidAt: new Date(),
          },
        },
      },
    })

    const paidOrderParams = { params: Promise.resolve({ id: paidPendingOrder.id }) }
    const paidOrderUpdate = await updateOrderDetails(
      new NextRequest('http://localhost/api/orders/' + paidPendingOrder.id, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ staffNote: 'attempted post-payment edit' }),
      }),
      paidOrderParams,
    )
    expect(paidOrderUpdate.status).toBe(409)

    const paidOrderCancellation = await updateOrderStatus(
      new NextRequest('http://localhost/api/orders/' + paidPendingOrder.id + '/status', {
        method: 'PUT',
        headers,
        body: JSON.stringify({ status: 'CANCELLED' }),
      }),
      paidOrderParams,
    )
    expect(paidOrderCancellation.status).toBe(409)

    const paidOrderDeletion = await deleteOrder(
      new NextRequest('http://localhost/api/orders/' + paidPendingOrder.id, {
        method: 'DELETE',
        headers,
      }),
      paidOrderParams,
    )
    expect(paidOrderDeletion.status).toBe(409)

    rateLimitPrefix = `loyalty-stamp:${businessA.id}:${user.id}:`

    const stamp = (orderId: string, customerPhone: string) => stampLoyalty(
      new NextRequest('http://localhost/api/loyalty', {
        method: 'POST',
        headers,
        body: JSON.stringify({ customerPhone, ruleId: rule.id, orderId }),
      })
    )

    const unpaidResponse = await stamp(unpaidOrder.id, '+256700000001')
    expect(unpaidResponse.status).toBe(409)

    const crossVenueResponse = await stamp(foreignPaidOrder.id, '+256700000001')
    expect(crossVenueResponse.status).toBe(409)

    const validResponse = await stamp(paidOrder.id, '+256700000001')
    expect(validResponse.status).toBe(200)
    const validBody = await validResponse.json()
    expect(validBody.stampsCount).toBe(1)
    expect(validBody.isComplete).toBe(false)

    const sameCustomerReplay = await stamp(paidOrder.id, '+256700000001')
    expect(sameCustomerReplay.status).toBe(409)

    const differentCustomerReplay = await stamp(paidOrder.id, '+256700000002')
    expect(differentCustomerReplay.status).toBe(409)

    const ledger = await db.loyaltyStamp.findMany({
      where: { businessId: businessA.id, orderId: paidOrder.id, ruleId: rule.id },
    })
    expect(ledger).toHaveLength(1)
    expect(ledger[0].stampedBy).toBe(user.id)
  } finally {
    if (businessIds.length) {
      await db.loyaltyStamp.deleteMany({ where: { businessId: { in: businessIds } } })
      await db.customerLoyalty.deleteMany({ where: { businessId: { in: businessIds } } })
      await db.loyaltyRule.deleteMany({ where: { businessId: { in: businessIds } } })
      await db.bill.deleteMany({ where: { businessId: { in: businessIds } } })
      await db.orderItem.deleteMany({ where: { order: { businessId: { in: businessIds } } } })
      await db.order.deleteMany({ where: { businessId: { in: businessIds } } })
      await db.session.deleteMany({ where: { businessId: { in: businessIds } } })
      await db.businessMembership.deleteMany({ where: { businessId: { in: businessIds } } })
    }
    if (rateLimitPrefix) {
      await db.rateLimitBucket.deleteMany({ where: { key: { startsWith: rateLimitPrefix } } })
    }
    if (userIds.length) await db.user.deleteMany({ where: { id: { in: userIds } } })
    if (businessIds.length) await db.business.deleteMany({ where: { id: { in: businessIds } } })
    if (organizationIds.length) await db.organization.deleteMany({ where: { id: { in: organizationIds } } })
  }
})
