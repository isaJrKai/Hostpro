import { randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import { expect, test } from 'bun:test';
import { db } from './db';
import { createBusinessSession } from './auth';
import { GET as listProperties, POST as createProperty } from '../app/api/short-stays/properties/route';
import { POST as createReservation } from '../app/api/short-stays/reservations/route';
import { PATCH as updateReservation } from '../app/api/short-stays/reservations/[reservationId]/route';
import { POST as createExportToken } from '../app/api/short-stays/properties/[propertyId]/export-token/route';
import { GET as getPublicCalendar } from '../app/api/public/short-stay-calendar/[token]/route';

const databaseTest = process.env.RUN_DATABASE_INTEGRATION_TESTS === '1' ? test : test.skip;

function apiRequest(url: string, token: string, method: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method,
    headers: {
      authorization: 'Bearer ' + token,
      'content-type': 'application/json',
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

databaseTest('short-stay properties are tenant-isolated and simultaneous overlapping stays cannot both book', async () => {
  const suffix = randomBytes(8).toString('hex');
  const organizationIds: string[] = [];
  const businessIds: string[] = [];
  const userIds: string[] = [];

  try {
    const organizationA = await db.organization.create({ data: { name: 'Short Stay Tenant A ' + suffix } });
    const organizationB = await db.organization.create({ data: { name: 'Short Stay Tenant B ' + suffix } });
    organizationIds.push(organizationA.id, organizationB.id);

    const businessA = await db.business.create({
      data: {
        organizationId: organizationA.id,
        name: 'Short Stay Venue A',
        type: 'HOTEL',
        venueCode: 'SSA' + suffix.slice(0, 4).toUpperCase(),
        onboardingComplete: true,
      },
    });
    const businessB = await db.business.create({
      data: {
        organizationId: organizationB.id,
        name: 'Short Stay Venue B',
        type: 'HOTEL',
        venueCode: 'SSB' + suffix.slice(0, 4).toUpperCase(),
        onboardingComplete: true,
      },
    });
    businessIds.push(businessA.id, businessB.id);

    const user = await db.user.create({
      data: {
        email: 'short-stay-owner-' + suffix + '@example.invalid',
        passwordHash: 'test-only-not-a-real-password-hash',
        name: 'Short Stay Test Owner',
        role: 'OWNER',
        businessId: businessA.id,
        businessMemberships: {
          create: { businessId: businessA.id, role: 'OWNER', isActive: true },
        },
      },
    });
    userIds.push(user.id);
    const session = await createBusinessSession({
      id: user.id,
      role: 'OWNER',
      name: user.name,
      businessId: businessA.id,
    });

    const localPropertyResponse = await createProperty(apiRequest(
      'http://localhost/api/short-stays/properties',
      session.token,
      'POST',
      {
        name: 'Local short-stay home',
        timezone: 'Africa/Kampala',
        maxGuests: 4,
        baseNightlyRate: 125,
        cleaningFee: 20,
        amenities: ['Wi-Fi'],
      },
    ));
    expect(localPropertyResponse.status).toBe(201);
    const localProperty = await localPropertyResponse.json() as { id: string; businessId: string };
    expect(localProperty.businessId).toBe(businessA.id);

    const foreignProperty = await db.shortStayProperty.create({
      data: {
        businessId: businessB.id,
        name: 'Foreign short-stay home',
        timezone: 'Africa/Kampala',
        maxGuests: 4,
        baseNightlyRate: 100,
        cleaningFee: 0,
      },
    });

    const listResponse = await listProperties(apiRequest(
      'http://localhost/api/short-stays/properties',
      session.token,
      'GET',
    ));
    expect(listResponse.status).toBe(200);
    const listed = await listResponse.json() as Array<{ id: string }>;
    expect(listed.map((item) => item.id)).toEqual([localProperty.id]);

    const foreignBooking = await createReservation(apiRequest(
      'http://localhost/api/short-stays/reservations',
      session.token,
      'POST',
      {
        propertyId: foreignProperty.id,
        guestName: 'Should not cross tenants',
        checkIn: '2027-03-10',
        checkOut: '2027-03-12',
        adults: 1,
        children: 0,
      },
    ));
    expect(foreignBooking.status).toBe(404);

    const booking = (guestName: string, checkIn = '2027-04-10', checkOut = '2027-04-13') => createReservation(apiRequest(
      'http://localhost/api/short-stays/reservations',
      session.token,
      'POST',
      {
        propertyId: localProperty.id,
        guestName,
        checkIn,
        checkOut,
        adults: 2,
        children: 0,
      },
    ));

    const sequential = await booking('Sequential baseline guest', '2027-04-01', '2027-04-03');
    if (sequential.status !== 201) {
      throw new Error('Single baseline booking failed: ' + sequential.status + ' ' + JSON.stringify(await sequential.clone().json().catch(() => null)));
    }

    const simultaneous = await Promise.all([
      booking('Concurrent guest A'),
      booking('Concurrent guest B'),
    ]);
    const statuses = simultaneous.map((response) => response.status).sort((a, b) => a - b);
    if (statuses[0] !== 201 || statuses[1] !== 409) {
      const details = await Promise.all(simultaneous.map(async (response) => ({
        status: response.status,
        body: await response.clone().json().catch(() => null),
      })));
      throw new Error('Concurrent booking outcomes were unexpected: ' + JSON.stringify(details));
    }

    const winningResponse = simultaneous.find((response) => response.status === 201);
    if (!winningResponse) throw new Error('No concurrent booking succeeded.');
    const winningStay = await winningResponse.json() as { id: string; status: string };
    expect(winningStay.status).toBe('CONFIRMED');

    const checkInResponse = await updateReservation(apiRequest(
      'http://localhost/api/short-stays/reservations/' + winningStay.id,
      session.token,
      'PATCH',
      { status: 'CHECKED_IN' },
    ), { params: Promise.resolve({ reservationId: winningStay.id }) });
    expect(checkInResponse.status).toBe(200);

    const checkoutResponse = await updateReservation(apiRequest(
      'http://localhost/api/short-stays/reservations/' + winningStay.id,
      session.token,
      'PATCH',
      { status: 'CHECKED_OUT' },
    ), { params: Promise.resolve({ reservationId: winningStay.id }) });
    expect(checkoutResponse.status).toBe(200);
    const finalStay = await checkoutResponse.json() as { status: string };
    expect(finalStay.status).toBe('CHECKED_OUT');

    // The SQL trigger must reject direct DB writes that bypass the API.
    const directStayData = {
      businessId: businessA.id,
      propertyId: localProperty.id,
      guestName: 'Direct database stay',
      guestEmail: 'private-guest@example.invalid',
      notes: 'PRIVATE INTERNAL NOTE - NEVER EXPORTED',
      checkIn: new Date('2027-05-01T00:00:00.000Z'),
      checkOut: new Date('2027-05-04T00:00:00.000Z'),
      nightlyRate: 100,
      cleaningFee: 0,
      totalAmount: 300,
      status: 'CONFIRMED',
      source: 'HOSTPRO',
    };
    await db.shortStayReservation.create({ data: directStayData });

    const exportTokenResponse = await createExportToken(apiRequest(
      'http://localhost/api/short-stays/properties/' + localProperty.id + '/export-token',
      session.token,
      'POST',
      { label: 'Privacy integration calendar' },
    ), { params: Promise.resolve({ propertyId: localProperty.id }) });
    expect(exportTokenResponse.status).toBe(201);
    const exportToken = await exportTokenResponse.json() as { token: string; calendarUrl: string };
    const publicCalendarResponse = await getPublicCalendar(
      new NextRequest(exportToken.calendarUrl),
      { params: Promise.resolve({ token: exportToken.token }) },
    );
    expect(publicCalendarResponse.status).toBe(200);
    const exportedCalendar = await publicCalendarResponse.text();
    expect(exportedCalendar).toContain('SUMMARY:Unavailable');
    expect(exportedCalendar).not.toContain('Direct database stay');
    expect(exportedCalendar).not.toContain('private-guest@example.invalid');
    expect(exportedCalendar).not.toContain('PRIVATE INTERNAL NOTE');

    const foreignTokenResponse = await createExportToken(apiRequest(
      'http://localhost/api/short-stays/properties/' + foreignProperty.id + '/export-token',
      session.token,
      'POST',
      {},
    ), { params: Promise.resolve({ propertyId: foreignProperty.id }) });
    expect(foreignTokenResponse.status).toBe(404);

    let duplicateDirectWriteRejected = false;
    try {
      await db.shortStayReservation.create({
        data: {
          ...directStayData,
          guestName: 'Overlapping direct database stay',
          checkIn: new Date('2027-05-02T00:00:00.000Z'),
          checkOut: new Date('2027-05-03T00:00:00.000Z'),
        },
      });
    } catch {
      duplicateDirectWriteRejected = true;
    }
    expect(duplicateDirectWriteRejected).toBe(true);

    const feed = await db.shortStayCalendarFeed.create({
      data: {
        businessId: businessA.id,
        propertyId: localProperty.id,
        platform: 'OTHER',
        label: 'Trigger integration test feed',
        urlCiphertext: 'test-only-encrypted-value',
        urlHash: randomBytes(32).toString('hex'),
        lastStatus: 'SUCCESS',
      },
    });
    await db.shortStayCalendarEvent.create({
      data: {
        feedId: feed.id,
        businessId: businessA.id,
        propertyId: localProperty.id,
        externalUid: 'trigger-test-' + suffix,
        startDate: new Date('2027-05-10T00:00:00.000Z'),
        endDate: new Date('2027-05-13T00:00:00.000Z'),
      },
    });
    let importedBlockWriteRejected = false;
    try {
      await db.shortStayReservation.create({
        data: {
          ...directStayData,
          guestName: 'Stay conflicting with imported iCal block',
          checkIn: new Date('2027-05-11T00:00:00.000Z'),
          checkOut: new Date('2027-05-12T00:00:00.000Z'),
        },
      });
    } catch {
      importedBlockWriteRejected = true;
    }
    expect(importedBlockWriteRejected).toBe(true);

    const invalidTransition = await updateReservation(apiRequest(
      'http://localhost/api/short-stays/reservations/' + winningStay.id,
      session.token,
      'PATCH',
      { status: 'CHECKED_IN' },
    ), { params: Promise.resolve({ reservationId: winningStay.id }) });
    expect(invalidTransition.status).toBe(409);
  } finally {
    if (businessIds.length) {
      await db.shortStayExportToken.deleteMany({ where: { businessId: { in: businessIds } } });
      await db.shortStayCalendarEvent.deleteMany({ where: { businessId: { in: businessIds } } });
      await db.shortStayCalendarFeed.deleteMany({ where: { businessId: { in: businessIds } } });
      await db.shortStayReservation.deleteMany({ where: { businessId: { in: businessIds } } });
      await db.shortStayProperty.deleteMany({ where: { businessId: { in: businessIds } } });
      await db.session.deleteMany({ where: { businessId: { in: businessIds } } });
      await db.businessMembership.deleteMany({ where: { businessId: { in: businessIds } } });
    }
    if (userIds.length) await db.user.deleteMany({ where: { id: { in: userIds } } });
    if (businessIds.length) await db.business.deleteMany({ where: { id: { in: businessIds } } });
    if (organizationIds.length) await db.organization.deleteMany({ where: { id: { in: organizationIds } } });
  }
});
