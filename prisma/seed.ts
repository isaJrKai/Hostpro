import { db } from '../src/lib/db'

async function seed() {
  try {
    console.log('Seeding database...')

    if (process.env.NODE_ENV === 'production') {
      throw new Error('Refusing to run demo seed in production')
    }

    const org = await db.organization.findFirst({ where: { name: 'Seed Org' } })
      ?? await db.organization.create({ data: { name: 'Seed Org' } })
    const existingBusiness = await db.business.findFirst({
      where: { name: 'Seed Business', organizationId: org.id },
    })
    const business = existingBusiness ?? await db.business.create({
      data: { organizationId: org.id, name: 'Seed Business', type: 'HOTEL' },
    })

    // Clear only rows owned by the demo tenant. Never wipe other businesses.
    await db.billItem.deleteMany({ where: { bill: { businessId: business.id } } })
    await db.bill.deleteMany({ where: { businessId: business.id } })
    await db.orderItem.deleteMany({ where: { order: { businessId: business.id } } })
    await db.order.deleteMany({ where: { businessId: business.id } })
    await db.tableReservation.deleteMany({ where: { businessId: business.id } })
    await db.housekeepingTask.deleteMany({ where: { businessId: business.id } })
    await db.roomReservation.deleteMany({ where: { businessId: business.id } })
    await db.menuItem.deleteMany({ where: { businessId: business.id } })
    await db.menuCategory.deleteMany({ where: { businessId: business.id } })
    await db.diningTable.deleteMany({ where: { businessId: business.id } })
    await db.staff.deleteMany({ where: { businessId: business.id } })
    await db.room.deleteMany({ where: { businessId: business.id } })
    await db.roomType.deleteMany({ where: { businessId: business.id } })

    console.log('Cleaned seed business data')

    // 1. Staff
    const staffData = [
      { name: 'James Wilson', email: 'james.wilson@hotel.com', phone: '555-0101', role: 'MANAGER', department: 'MANAGEMENT', status: 'ACTIVE', hourlyRate: 35 },
      { name: 'Sarah Chen', email: 'sarah.chen@hotel.com', phone: '555-0102', role: 'RECEPTIONIST', department: 'FRONT_DESK', status: 'ACTIVE', hourlyRate: 22 },
      { name: 'Mike Johnson', email: 'mike.johnson@hotel.com', phone: '555-0103', role: 'BARTENDER', department: 'BAR', status: 'ACTIVE', hourlyRate: 18 },
      { name: 'David Kim', email: 'david.kim@hotel.com', phone: '555-0104', role: 'BARTENDER', department: 'BAR', status: 'ACTIVE', hourlyRate: 18 },
      { name: 'Emma Davis', email: 'emma.davis@hotel.com', phone: '555-0105', role: 'SERVER', department: 'RESTAURANT', status: 'ACTIVE', hourlyRate: 15 },
      { name: 'Lisa Park', email: 'lisa.park@hotel.com', phone: '555-0106', role: 'SERVER', department: 'RESTAURANT', status: 'ACTIVE', hourlyRate: 15 },
      { name: 'Robert Martinez', email: 'robert.martinez@hotel.com', phone: '555-0107', role: 'CHEF', department: 'KITCHEN', status: 'ACTIVE', hourlyRate: 28 },
      { name: 'Anna Lee', email: 'anna.lee@hotel.com', phone: '555-0108', role: 'HOUSEKEEPER', department: 'HOUSEKEEPING', status: 'ACTIVE', hourlyRate: 14 },
    ]
    const staff = await Promise.all(staffData.map((s) => db.staff.create({ data: { ...s, businessId: business.id } })))
    console.log(`Created ${staff.length} staff members`)

    // 2. Room Types
    const standardAmenities = JSON.stringify(['WiFi', 'TV', 'Air Conditioning', 'Mini Fridge'])
    const deluxeAmenities = JSON.stringify(['WiFi', 'TV', 'Air Conditioning', 'Mini Bar', 'Coffee Machine', 'Bathrobe'])
    const suiteAmenities = JSON.stringify(['WiFi', 'TV', 'Air Conditioning', 'Mini Bar', 'Coffee Machine', 'Bathrobe', 'Living Room', 'Jacuzzi'])
    const presidentialAmenities = JSON.stringify(['WiFi', 'TV', 'Air Conditioning', 'Mini Bar', 'Coffee Machine', 'Bathrobe', 'Living Room', 'Jacuzzi', 'Butler Service', 'Private Balcony', 'Kitchen'])

    const roomTypes = await Promise.all([
      db.roomType.create({ data: { name: 'Standard Room', description: 'Comfortable room with essential amenities', basePrice: 99, maxGuests: 2, amenities: standardAmenities, businessId: business.id } }),
      db.roomType.create({ data: { name: 'Deluxe Room', description: 'Spacious room with premium amenities', basePrice: 179, maxGuests: 3, amenities: deluxeAmenities, businessId: business.id } }),
      db.roomType.create({ data: { name: 'Suite', description: 'Luxurious suite with separate living area', basePrice: 299, maxGuests: 4, amenities: suiteAmenities, businessId: business.id } }),
      db.roomType.create({ data: { name: 'Presidential Suite', description: 'The ultimate in luxury and comfort', basePrice: 499, maxGuests: 6, amenities: presidentialAmenities, businessId: business.id } }),
    ])
    console.log(`Created ${roomTypes.length} room types`)

    // 3. Rooms
    const now = new Date()
    const roomsData = [
      { number: '101', floor: 1, typeId: roomTypes[0].id, status: 'AVAILABLE', businessId: business.id },
      { number: '102', floor: 1, typeId: roomTypes[0].id, status: 'OCCUPIED', businessId: business.id },
      { number: '103', floor: 1, typeId: roomTypes[0].id, status: 'MAINTENANCE', businessId: business.id },
      { number: '104', floor: 1, typeId: roomTypes[1].id, status: 'AVAILABLE', businessId: business.id },
      { number: '201', floor: 2, typeId: roomTypes[1].id, status: 'RESERVED', businessId: business.id },
      { number: '202', floor: 2, typeId: roomTypes[1].id, status: 'OCCUPIED', businessId: business.id },
      { number: '203', floor: 2, typeId: roomTypes[2].id, status: 'AVAILABLE', businessId: business.id },
      { number: '204', floor: 2, typeId: roomTypes[2].id, status: 'AVAILABLE', businessId: business.id },
      { number: '301', floor: 3, typeId: roomTypes[2].id, status: 'OCCUPIED', businessId: business.id },
      { number: '302', floor: 3, typeId: roomTypes[2].id, status: 'AVAILABLE', businessId: business.id },
      { number: '303', floor: 3, typeId: roomTypes[3].id, status: 'OCCUPIED', businessId: business.id },
      { number: '304', floor: 3, typeId: roomTypes[3].id, status: 'AVAILABLE', businessId: business.id },
    ]
    const rooms = await Promise.all(roomsData.map((r) => db.room.create({ data: r })))
    console.log(`Created ${rooms.length} rooms`)

    // 4. Menu Categories
    const categories = await Promise.all([
      db.menuCategory.create({ data: { name: 'Appetizers', type: 'FOOD', sortOrder: 1, businessId: business.id } }),
      db.menuCategory.create({ data: { name: 'Main Course', type: 'FOOD', sortOrder: 2, businessId: business.id } }),
      db.menuCategory.create({ data: { name: 'Desserts', type: 'DESSERT', sortOrder: 3, businessId: business.id } }),
      db.menuCategory.create({ data: { name: 'Cocktails', type: 'DRINK', sortOrder: 4, businessId: business.id } }),
      db.menuCategory.create({ data: { name: 'Beer & Wine', type: 'DRINK', sortOrder: 5, businessId: business.id } }),
      db.menuCategory.create({ data: { name: 'Soft Drinks', type: 'DRINK', sortOrder: 6, businessId: business.id } }),
      db.menuCategory.create({ data: { name: 'Specials', type: 'SPECIAL', sortOrder: 7, businessId: business.id } }),
      db.menuCategory.create({ data: { name: 'Late Night', type: 'FOOD', sortOrder: 8, businessId: business.id } }),
    ])
    console.log(`Created ${categories.length} menu categories`)

    // 5. Menu Items
    const menuItemsData = [
      // Appetizers (0)
      { name: 'Crispy Calamari', description: 'Lightly breaded and fried squid rings with marinara sauce', price: 14.99, categoryId: categories[0].id, prepTime: 12 },
      { name: 'Bruschetta', description: 'Toasted bread topped with fresh tomatoes, basil, and olive oil', price: 11.99, categoryId: categories[0].id, prepTime: 8 },
      { name: 'Shrimp Cocktail', description: 'Chilled jumbo shrimp with cocktail sauce', price: 16.99, categoryId: categories[0].id, prepTime: 10 },
      // Main Course (1)
      { name: 'Grilled Ribeye Steak', description: '12oz prime ribeye grilled to perfection with garlic butter', price: 42.99, categoryId: categories[1].id, prepTime: 25 },
      { name: 'Pan-Seared Salmon', description: 'Atlantic salmon with lemon dill sauce and seasonal vegetables', price: 34.99, categoryId: categories[1].id, prepTime: 20 },
      { name: 'Truffle Pasta', description: 'Fresh fettuccine in a creamy truffle mushroom sauce', price: 28.99, categoryId: categories[1].id, prepTime: 18 },
      // Desserts (2)
      { name: 'Tiramisu', description: 'Classic Italian layered coffee dessert', price: 12.99, categoryId: categories[2].id, prepTime: 5 },
      { name: 'Crème Brûlée', description: 'Vanilla custard with caramelized sugar crust', price: 11.99, categoryId: categories[2].id, prepTime: 5 },
      { name: 'Chocolate Lava Cake', description: 'Warm chocolate cake with molten center and vanilla ice cream', price: 13.99, categoryId: categories[2].id, prepTime: 15 },
      // Cocktails (3)
      { name: 'Old Fashioned', description: 'Bourbon, bitters, sugar, and orange peel', price: 15.99, categoryId: categories[3].id, prepTime: 3 },
      { name: 'Margarita', description: 'Tequila, triple sec, and fresh lime juice', price: 14.99, categoryId: categories[3].id, prepTime: 3 },
      { name: 'Espresso Martini', description: 'Vodka, coffee liqueur, and fresh espresso', price: 16.99, categoryId: categories[3].id, prepTime: 4 },
      // Beer & Wine (4)
      { name: 'Craft IPA', description: 'Local brewery IPA, 16oz draft', price: 8.99, categoryId: categories[4].id, prepTime: 1 },
      { name: 'Merlot', description: 'California Merlot, glass pour', price: 12.99, categoryId: categories[4].id, prepTime: 1 },
      { name: 'Champagne', description: 'French Brut Champagne, glass', price: 18.99, categoryId: categories[4].id, prepTime: 1 },
      // Soft Drinks (5)
      { name: 'Fresh Lemonade', description: 'House-made lemonade with mint', price: 5.99, categoryId: categories[5].id, prepTime: 3 },
      { name: 'Iced Tea', description: 'Southern-style iced tea', price: 4.99, categoryId: categories[5].id, prepTime: 2 },
      { name: 'Sparkling Water', description: 'Premium sparkling mineral water', price: 3.99, categoryId: categories[5].id, prepTime: 1 },
      // Specials (6)
      { name: 'Chef\'s Tasting Menu', description: '5-course chef\'s selection with wine pairing option', price: 89.99, categoryId: categories[6].id, prepTime: 45 },
      { name: 'Seafood Platter', description: 'Lobster, crab, shrimp, and oysters for two', price: 79.99, categoryId: categories[6].id, prepTime: 30 },
      { name: 'Wagyu Burger', description: 'A5 Wagyu beef with truffle aioli and aged cheddar', price: 29.99, categoryId: categories[6].id, prepTime: 20 },
      // Late Night (7)
      { name: 'Loaded Nachos', description: 'Tortilla chips with cheese, jalapeños, sour cream, and guacamole', price: 15.99, categoryId: categories[7].id, prepTime: 12 },
      { name: 'Chicken Wings', description: '10 wings with choice of buffalo, BBQ, or garlic parmesan', price: 14.99, categoryId: categories[7].id, prepTime: 18 },
      { name: 'Late Night Burger', description: 'Double patty with bacon, cheese, and fries', price: 17.99, categoryId: categories[7].id, prepTime: 15 },
    ]
    const menuItems = await Promise.all(menuItemsData.map((item) => db.menuItem.create({ data: { ...item, businessId: business.id } })))
    console.log(`Created ${menuItems.length} menu items`)

    // 6. Dining Tables
    const tablesData = [
      { name: 'T1', capacity: 2, location: 'Bar Area', status: 'AVAILABLE', businessId: business.id },
      { name: 'T2', capacity: 2, location: 'Bar Area', status: 'AVAILABLE', businessId: business.id },
      { name: 'T3', capacity: 4, location: 'Main Floor', status: 'OCCUPIED', businessId: business.id },
      { name: 'T4', capacity: 4, location: 'Main Floor', status: 'OCCUPIED', businessId: business.id },
      { name: 'T5', capacity: 4, location: 'Main Floor', status: 'AVAILABLE', businessId: business.id },
      { name: 'T6', capacity: 6, location: 'Main Floor', status: 'OCCUPIED', businessId: business.id },
      { name: 'T7', capacity: 6, location: 'Patio', status: 'AVAILABLE', businessId: business.id },
      { name: 'T8', capacity: 8, location: 'Patio', status: 'AVAILABLE', businessId: business.id },
      { name: 'T9', capacity: 8, location: 'Private Room', status: 'RESERVED', businessId: business.id },
      { name: 'T10', capacity: 10, location: 'Private Room', status: 'AVAILABLE', businessId: business.id },
    ]
    const tables = await Promise.all(tablesData.map((t) => db.diningTable.create({ data: t })))
    console.log(`Created ${tables.length} dining tables`)

    // 7. Room Reservations
    const yesterday = new Date(now)
    yesterday.setDate(yesterday.getDate() - 1)
    const tomorrow = new Date(now)
    tomorrow.setDate(tomorrow.getDate() + 1)
    const nextWeek = new Date(now)
    nextWeek.setDate(nextWeek.getDate() + 7)
    const twoDaysAgo = new Date(now)
    twoDaysAgo.setDate(twoDaysAgo.getDate() - 2)
    const fourDaysAgo = new Date(now)
    fourDaysAgo.setDate(fourDaysAgo.getDate() - 4)

    const reservations = await Promise.all([
      db.roomReservation.create({
        data: {
          guestName: 'John Smith', guestEmail: 'john@email.com', guestPhone: '555-1001',
          roomId: rooms[1].id, checkIn: yesterday, checkOut: tomorrow,
          status: 'CHECKED_IN', adults: 2, children: 0,
          totalAmount: 99 * 2, businessId: business.id,
        },
      }),
      db.roomReservation.create({
        data: {
          guestName: 'Emily Brown', guestEmail: 'emily@email.com', guestPhone: '555-1002',
          roomId: rooms[4].id, checkIn: nextWeek, checkOut: new Date(nextWeek.getTime() + 3 * 86400000),
          status: 'CONFIRMED', adults: 1, children: 1,
          totalAmount: 179 * 3, businessId: business.id,
        },
      }),
      db.roomReservation.create({
        data: {
          guestName: 'Michael Davis', guestEmail: 'michael@email.com', guestPhone: '555-1003',
          roomId: rooms[0].id, checkIn: fourDaysAgo, checkOut: twoDaysAgo,
          status: 'COMPLETED', adults: 2, children: 0,
          totalAmount: 99 * 2, businessId: business.id,
        },
      }),
    ])
    console.log(`Created ${reservations.length} room reservations`)

    // 8. Orders
    const order1 = await db.order.create({
      data: {
        orderNumber: 'ORD-' + format(now, 'yyyyMMdd') + '-0001',
        businessId: business.id,
        tableId: tables[2].id, type: 'DINE_IN', status: 'COMPLETED', totalAmount: 0,
        items: {
          create: [
            { menuItemId: menuItems[0].id, quantity: 1, price: 14.99, status: 'SERVED' },
            { menuItemId: menuItems[3].id, quantity: 2, price: 42.99, status: 'SERVED' },
            { menuItemId: menuItems[7].id, quantity: 1, price: 11.99, status: 'SERVED' },
          ],
        },
      },
    })
    await db.order.update({ where: { id: order1.id }, data: { totalAmount: 14.99 + 42.99 * 2 + 11.99 } })

    const order2 = await db.order.create({
      data: {
        orderNumber: 'ORD-' + format(now, 'yyyyMMdd') + '-0002',
        businessId: business.id,
        tableId: tables[3].id, type: 'DINE_IN', status: 'PREPARING', totalAmount: 0,
        items: {
          create: [
            { menuItemId: menuItems[1].id, quantity: 1, price: 11.99, status: 'PREPARING' },
            { menuItemId: menuItems[4].id, quantity: 1, price: 34.99, status: 'PREPARING' },
          ],
        },
      },
    })
    await db.order.update({ where: { id: order2.id }, data: { totalAmount: 11.99 + 34.99 } })

    const order3 = await db.order.create({
      data: {
        orderNumber: 'ORD-' + format(now, 'yyyyMMdd') + '-0003',
        businessId: business.id,
        tableId: tables[5].id, type: 'DINE_IN', status: 'COMPLETED', totalAmount: 0,
        items: {
          create: [
            { menuItemId: menuItems[9].id, quantity: 4, price: 15.99, status: 'SERVED' },
            { menuItemId: menuItems[12].id, quantity: 3, price: 8.99, status: 'SERVED' },
            { menuItemId: menuItems[15].id, quantity: 2, price: 5.99, status: 'SERVED' },
            { menuItemId: menuItems[21].id, quantity: 2, price: 14.99, status: 'SERVED' },
          ],
        },
      },
    })
    await db.order.update({ where: { id: order3.id }, data: { totalAmount: 15.99 * 4 + 8.99 * 3 + 5.99 * 2 + 14.99 * 2 } })

    const order4 = await db.order.create({
      data: {
        orderNumber: 'ORD-' + format(now, 'yyyyMMdd') + '-0004',
        businessId: business.id,
        tableId: tables[0].id, type: 'BAR', status: 'COMPLETED', totalAmount: 0,
        items: {
          create: [
            { menuItemId: menuItems[9].id, quantity: 2, price: 15.99, status: 'SERVED' },
            { menuItemId: menuItems[11].id, quantity: 1, price: 16.99, status: 'SERVED' },
          ],
        },
      },
    })
    await db.order.update({ where: { id: order4.id }, data: { totalAmount: 15.99 * 2 + 16.99 } })

    const order5 = await db.order.create({
      data: {
        orderNumber: 'ORD-' + format(now, 'yyyyMMdd') + '-0005',
        businessId: business.id,
        type: 'ROOM_SERVICE', status: 'READY', totalAmount: 0,
        items: {
          create: [
            { menuItemId: menuItems[2].id, quantity: 1, price: 16.99, status: 'READY' },
            { menuItemId: menuItems[6].id, quantity: 1, price: 28.99, status: 'READY' },
          ],
        },
      },
    })
    await db.order.update({ where: { id: order5.id }, data: { totalAmount: 16.99 + 28.99 } })
    console.log('Created 5 orders')

    // 9. Bills
    await db.bill.create({
      data: {
        billNumber: 'BIL-' + format(now, 'yyyyMMdd') + '-0001',
        businessId: business.id,
        type: 'RESTAURANT', guestName: 'Table T3',
        subtotal: 112.96, taxRate: 0.1, taxAmount: 11.30, discount: 0, totalAmount: 124.26,
        paymentMethod: 'CASH', paymentStatus: 'PAID',
        items: {
          create: [
            { description: 'Crispy Calamari', quantity: 1, unitPrice: 14.99, total: 14.99 },
            { description: 'Grilled Ribeye Steak', quantity: 2, unitPrice: 42.99, total: 85.98 },
            { description: 'Crème Brûlée', quantity: 1, unitPrice: 11.99, total: 11.99 },
          ],
        },
      },
    })

    await db.bill.create({
      data: {
        billNumber: 'BIL-' + format(now, 'yyyyMMdd') + '-0002',
        businessId: business.id,
        type: 'BAR', guestName: 'Bar Customer',
        subtotal: 48.97, taxRate: 0.1, taxAmount: 4.90, discount: 0, totalAmount: 53.87,
        paymentMethod: 'CARD', paymentStatus: 'PAID',
        items: {
          create: [
            { description: 'Old Fashioned x2', quantity: 2, unitPrice: 15.99, total: 31.98 },
            { description: 'Espresso Martini', quantity: 1, unitPrice: 16.99, total: 16.99 },
          ],
        },
      },
    })

    await db.bill.create({
      data: {
        billNumber: 'BIL-' + format(now, 'yyyyMMdd') + '-0003',
        businessId: business.id,
        type: 'RESTAURANT', guestName: 'Table T6',
        subtotal: 120.83, taxRate: 0.1, taxAmount: 12.08, discount: 0, totalAmount: 132.91,
        paymentStatus: 'UNPAID',
        items: {
          create: [
            { description: 'Old Fashioned x4', quantity: 4, unitPrice: 15.99, total: 63.96 },
            { description: 'Craft IPA x3', quantity: 3, unitPrice: 8.99, total: 26.97 },
            { description: 'Fresh Lemonade x2', quantity: 2, unitPrice: 5.99, total: 11.98 },
            { description: 'Chicken Wings x2', quantity: 2, unitPrice: 14.99, total: 29.98 },
          ],
        },
      },
    })
    console.log('Created 3 bills')

    console.log('\nDatabase seeded successfully!')
  } catch (error) {
    console.error('Seeding error:', error)
    process.exit(1)
  }
}

function format(date: Date, fmt: string): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return fmt.replace('yyyy', String(y)).replace('MM', m).replace('dd', d)
}

seed()
