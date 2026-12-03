import { randomBytes } from 'crypto'
import { NextRequest } from 'next/server'
import { expect, test } from 'bun:test'
import { db } from './db'
import { createBusinessSession } from './auth'
import { POST as createInventoryItem } from '../app/api/inventory/items/route'
import { PUT as updateInventoryItem } from '../app/api/inventory/items/[id]/route'
import { POST as createStockMovement } from '../app/api/inventory/stock/movement/route'
import { POST as createStockCount } from '../app/api/inventory/stock/count/route'
import { PUT as updateStockCountLines } from '../app/api/inventory/stock/count/[id]/lines/route'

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
