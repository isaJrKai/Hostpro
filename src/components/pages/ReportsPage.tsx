'use client'

import { useCallback, useState } from 'react'
import { apiFetch } from '@/lib/api-client'
import { useQuery } from '@tanstack/react-query'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import {
  DollarSign, Receipt, ShoppingCart, TrendingUp, BarChart3,
  FileSpreadsheet, FileText, FileDown, Printer, Loader2,
} from 'lucide-react'
import { useCurrency } from '@/lib/format'
import { toast } from 'sonner'
import { EmptyState } from '@/components/ui/empty-state'
import { useEffect } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts'

// ─── Types ──────────────────────────────────────────────────────────────────

interface Bill {
  id: string; billNumber: string; type: string; guestName: string
  subtotal: number; taxRate: number; taxAmount: number; discount: number
  totalAmount: number; paymentMethod: string | null; paymentStatus: string
  items: { id: string; description: string; quantity: number; unitPrice: number; total: number }[]
  createdAt: string
}

interface Order {
  id: string; orderNumber: string; type: string; status: string
  totalAmount: number; createdAt: string
}

interface BusinessSettings {
  hotelName?: string
  currency?: string
  currencySymbol?: string
  tagline?: string
}

const COLORS = ['#f59e0b', '#10b981', '#f43f5e', '#8b5cf6', '#06b6d4', '#84cc16']

// ─── Print Styles ───────────────────────────────────────────────────────────

const printStyleId = 'reports-print-styles'

function injectPrintStyles() {
  if (document.getElementById(printStyleId)) return
  const style = document.createElement('style')
  style.id = printStyleId
  style.textContent = `
    @media print {
      body * {
        visibility: hidden !important;
      }
      #reports-print-area,
      #reports-print-area * {
        visibility: visible !important;
      }
      #reports-print-area {
        position: absolute;
        left: 0;
        top: 0;
        width: 100%;
        padding: 0 !important;
        margin: 0 !important;
      }
      #reports-print-area .print-header {
        display: block !important;
        margin-bottom: 24px;
        padding-bottom: 12px;
        border-bottom: 2px solid #333;
      }
      #reports-print-area .print-header h1 {
        font-size: 24px !important;
        margin: 0 0 4px 0 !important;
        color: #000 !important;
      }
      #reports-print-area .print-header p {
        font-size: 12px !important;
        color: #666 !important;
        margin: 0 !important;
      }
      #reports-print-area .print-summary-grid {
        display: grid !important;
        grid-template-columns: repeat(4, 1fr) !important;
        gap: 16px !important;
        margin-bottom: 24px !important;
      }
      #reports-print-area .print-summary-card {
        border: 1px solid #ddd !important;
        border-radius: 8px !important;
        padding: 12px !important;
      }
      #reports-print-area .print-summary-card .label {
        font-size: 11px !important;
        color: #888 !important;
        text-transform: uppercase !important;
      }
      #reports-print-area .print-summary-card .value {
        font-size: 20px !important;
        font-weight: 700 !important;
        color: #000 !important;
      }
      #reports-print-area .print-chart-grid {
        display: grid !important;
        grid-template-columns: repeat(2, 1fr) !important;
        gap: 24px !important;
      }
      #reports-print-area .print-chart-section {
        break-inside: avoid !important;
        border: 1px solid #ddd !important;
        border-radius: 8px !important;
        padding: 16px !important;
      }
      #reports-print-area .print-chart-section h3 {
        font-size: 14px !important;
        font-weight: 600 !important;
        margin: 0 0 12px 0 !important;
        color: #000 !important;
      }
      #reports-print-area .recharts-wrapper,
      #reports-print-area .recharts-surface {
        overflow: visible !important;
      }
      @page {
        margin: 1.5cm;
        size: A4;
      }
    }
  `
  document.head.appendChild(style)
}

function removePrintStyles() {
  const el = document.getElementById(printStyleId)
  if (el) el.remove()
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function ReportsPage() {
  const { format, currencyCode, currencySymbol } = useCurrency()
  const [exporting, setExporting] = useState<string | null>(null)

  const { data: bills = [], isLoading: billsLoading, isError: billsError } = useQuery<Bill[]>({
    queryKey: ['bills'],
    queryFn: () => apiFetch('/api/bills').then((r) => r.json()),
  })

  const { data: orders = [], isLoading: ordersLoading, isError: ordersError } = useQuery<Order[]>({
    queryKey: ['orders'],
    queryFn: () => apiFetch('/api/orders').then((r) => r.json()),
  })

  const { data: settings } = useQuery<BusinessSettings>({
    queryKey: ['settings-for-export'],
    queryFn: () => fetch('/api/settings').then((r) => r.json()),
    staleTime: 60_000,
  })

  const businessName = settings?.hotelName || 'HostPro'

  // ─── Computed Data ───────────────────────────────────────────────────────

  const paidBills = bills.filter((b) => b.paymentStatus === 'PAID')
  const totalRevenue = paidBills.reduce((s, b) => s + b.totalAmount, 0)
  const avgBill = bills.length > 0 ? bills.reduce((s, b) => s + b.totalAmount, 0) / bills.length : 0

  const revenueByType = bills.reduce<Record<string, number>>((acc, b) => { acc[b.type] = (acc[b.type] || 0) + b.totalAmount; return acc }, {})
  const revenueTypeData = Object.entries(revenueByType).map(([name, value]) => ({ name: name.replace('_', ' '), value: Math.round(value * 100) / 100 }))

  const paymentMethods = paidBills.reduce<Record<string, number>>((acc, b) => { const m = b.paymentMethod || 'UNKNOWN'; acc[m] = (acc[m] || 0) + 1; return acc }, {})
  const paymentData = Object.entries(paymentMethods).map(([name, value]) => ({ name: name.replace('_', ' '), value }))

  const orderTypes = orders.reduce<Record<string, number>>((acc, o) => { acc[o.type] = (acc[o.type] || 0) + 1; return acc }, {})
  const orderTypeData = Object.entries(orderTypes).map(([name, value]) => ({ name: name.replace('_', ' '), value }))

  const orderStatuses = orders.reduce<Record<string, number>>((acc, o) => { acc[o.status] = (acc[o.status] || 0) + 1; return acc }, {})
  const orderStatusData = Object.entries(orderStatuses).map(([name, value]) => ({ name, value }))

  // ─── Helpers ─────────────────────────────────────────────────────────────

  const now = new Date()
  const dateStr = now.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
  const reportPeriod = 'All Time'

  useEffect(() => {
    if (billsError) toast.error('Failed to load bills data')
  }, [billsError])

  useEffect(() => {
    if (ordersError) toast.error('Failed to load orders data')
  }, [ordersError])

  const rawFormat = (amount: number) => {
    const sym = currencySymbol || ''
    return `${sym}${amount.toFixed(2)}`
  }

  const formatDateStr = (d: string) => {
    try { return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) } catch { return d }
  }

  // ─── Excel Export ────────────────────────────────────────────────────────

  const exportExcel = useCallback(async () => {
    setExporting('excel')
    try {
      const XLSX = await import('xlsx')
      const wb = XLSX.utils.book_new()

      // Title styling helper
      const titleRow = [[`${businessName} — Reports`, '', '', '']]
      const subtitleRow = [[`Generated: ${dateStr} at ${timeStr} | Period: ${reportPeriod}`, '', '', '']]
      const blankRow = [['', '', '', '']]

      // ── Sheet 1: Revenue Summary ──
      const revenueData = Object.entries(revenueByType).map(([type, amount]) => ({
        'Bill Type': type.replace('_', ' '),
        'Total Bills': bills.filter(b => b.type === type).length,
        'Revenue': amount,
        'Paid Bills': bills.filter(b => b.type === type && b.paymentStatus === 'PAID').length,
      }))
      const revenueTotal = revenueData.reduce((s, r) => s + r.Revenue, 0)
      revenueData.push({ 'Bill Type': 'TOTAL', 'Total Bills': bills.length, 'Revenue': revenueTotal, 'Paid Bills': paidBills.length })

      const revenueSheet = XLSX.utils.aoa_to_sheet([
        [`${businessName}`],
        ['Revenue Summary Report'],
        [`Period: ${reportPeriod} | Generated: ${dateStr}`],
        [],
        ['Bill Type', 'Total Bills', 'Revenue', 'Paid Bills'],
        ...revenueData.map(r => [r['Bill Type'], r['Total Bills'], r['Revenue'], r['Paid Bills']]),
        [],
        ['Summary'],
        ['Total Revenue', revenueTotal],
        ['Total Bills', bills.length],
        ['Total Orders', orders.length],
        ['Avg Bill Amount', Math.round(avgBill * 100) / 100],
      ])
      revenueSheet['!cols'] = [{ wch: 20 }, { wch: 14 }, { wch: 16 }, { wch: 14 }]
      XLSX.utils.book_append_sheet(wb, revenueSheet, 'Revenue Summary')

      // ── Sheet 2: Bills ──
      const billsRows = [
        [`${businessName}`],
        ['Bills Report'],
        [`Period: ${reportPeriod} | Generated: ${dateStr}`],
        [],
        ['Bill #', 'Guest', 'Type', 'Subtotal', 'Tax', 'Discount', 'Total', 'Payment Method', 'Status', 'Date'],
        ...bills.map(b => [
          b.billNumber, b.guestName, b.type.replace('_', ' '), b.subtotal, b.taxAmount, b.discount, b.totalAmount,
          (b.paymentMethod || 'N/A').replace('_', ' '), b.paymentStatus, formatDateStr(b.createdAt),
        ]),
      ]
      const billsSheet = XLSX.utils.aoa_to_sheet(billsRows)
      billsSheet['!cols'] = [
        { wch: 14 }, { wch: 20 }, { wch: 14 }, { wch: 12 }, { wch: 10 }, { wch: 10 },
        { wch: 14 }, { wch: 16 }, { wch: 12 }, { wch: 14 },
      ]
      XLSX.utils.book_append_sheet(wb, billsSheet, 'Bills')

      // ── Sheet 3: Orders ──
      const ordersRows = [
        [`${businessName}`],
        ['Orders Report'],
        [`Period: ${reportPeriod} | Generated: ${dateStr}`],
        [],
        ['Order #', 'Type', 'Status', 'Amount', 'Date'],
        ...orders.map(o => [
          o.orderNumber, o.type.replace('_', ' '), o.status, o.totalAmount, formatDateStr(o.createdAt),
        ]),
      ]
      const ordersSheet = XLSX.utils.aoa_to_sheet(ordersRows)
      ordersSheet['!cols'] = [{ wch: 14 }, { wch: 16 }, { wch: 14 }, { wch: 14 }, { wch: 14 }]
      XLSX.utils.book_append_sheet(wb, ordersSheet, 'Orders')

      // ── Sheet 4: Menu Performance ──
      const menuPerformance: Record<string, { name: string; quantity: number; revenue: number; count: number }> = {}
      for (const bill of bills) {
        for (const item of bill.items) {
          if (!menuPerformance[item.description]) {
            menuPerformance[item.description] = { name: item.description, quantity: 0, revenue: 0, count: 0 }
          }
          menuPerformance[item.description].quantity += item.quantity
          menuPerformance[item.description].revenue += item.total
          menuPerformance[item.description].count += 1
        }
      }
      const menuRows = [
        [`${businessName}`],
        ['Menu Performance Report'],
        [`Period: ${reportPeriod} | Generated: ${dateStr}`],
        [],
        ['Item', 'Qty Sold', 'Revenue', 'Times Ordered'],
        ...Object.values(menuPerformance)
          .sort((a, b) => b.revenue - a.revenue)
          .map(m => [m.name, m.quantity, Math.round(m.revenue * 100) / 100, m.count]),
      ]
      const menuSheet = XLSX.utils.aoa_to_sheet(menuRows)
      menuSheet['!cols'] = [{ wch: 30 }, { wch: 12 }, { wch: 14 }, { wch: 16 }]
      XLSX.utils.book_append_sheet(wb, menuSheet, 'Menu Performance')

      XLSX.writeFile(wb, `${businessName.replace(/\s+/g, '_')}_Report_${now.toISOString().slice(0, 10)}.xlsx`)
      toast.success('Excel report exported successfully')
    } catch (err) {
      console.error('Excel export failed:', err)
      toast.error('Failed to export Excel report')
    } finally {
      setExporting(null)
    }
  }, [bills, orders, businessName, revenueByType, paidBills, avgBill, dateStr, timeStr, currencySymbol])

  // ─── PDF Export ──────────────────────────────────────────────────────────

  const exportPDF = useCallback(async () => {
    setExporting('pdf')
    try {
      const { default: jsPDF } = await import('jspdf')
      await import('jspdf-autotable')

      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
      const pageWidth = doc.internal.pageSize.getWidth()
      const pageHeight = doc.internal.pageSize.getHeight()
      const margin = 15
      let yOffset = margin

      // ── Header ──
      doc.setFillColor(15, 15, 15)
      doc.rect(0, 0, pageWidth, 28, 'F')
      doc.setTextColor(255, 255, 255)
      doc.setFontSize(18)
      doc.setFont('helvetica', 'bold')
      doc.text(businessName, margin, 16)
      doc.setFontSize(10)
      doc.setFont('helvetica', 'normal')
      doc.text(`${reportPeriod} Report  |  Generated: ${dateStr} at ${timeStr}`, margin, 23)

      const totalPagesExp = '{total}'
      doc.setFontSize(8)
      doc.text(
        `Page 1 of ${totalPagesExp}`,
        pageWidth / 2,
        23,
        { align: 'center' }
      )

      // ── Summary Section ──
      yOffset = 36
      doc.setTextColor(50, 50, 50)
      doc.setFontSize(13)
      doc.setFont('helvetica', 'bold')
      doc.text('Summary', margin, yOffset)

      yOffset += 4
      const summaryData = [
        ['Metric', 'Value'],
        ['Total Revenue', rawFormat(totalRevenue)],
        ['Total Bills', String(bills.length)],
        ['Total Orders', String(orders.length)],
        ['Average Bill Amount', rawFormat(avgBill)],
        ['Paid Bills', String(paidBills.length)],
      ]

      ;(doc as unknown as { autoTable: (options: Record<string, unknown>) => void }).autoTable({
        startY: yOffset,
        body: summaryData,
        theme: 'grid',
        headStyles: { fillColor: [15, 15, 15], textColor: [255, 255, 255], fontStyle: 'bold' },
        bodyStyles: { fontSize: 9 },
        alternateRowStyles: { fillColor: [245, 245, 245] },
        columnStyles: {
          0: { fontStyle: 'bold', cellWidth: 50 },
          1: { halign: 'right', cellWidth: 50 },
        },
        margin: { left: margin, right: margin },
      })

      yOffset = (doc as any).lastAutoTable.finalY + 10

      // ── Revenue by Type Table ──
      doc.setFontSize(13)
      doc.setFont('helvetica', 'bold')
      doc.text('Revenue by Bill Type', margin, yOffset)

      const revTableData = Object.entries(revenueByType).map(([type, amount]) => [
        type.replace('_', ' '),
        String(bills.filter(b => b.type === type).length),
        rawFormat(amount),
      ])

      ;(doc as unknown as { autoTable: (options: Record<string, unknown>) => void }).autoTable({
        startY: yOffset + 4,
        head: [['Bill Type', 'Bills', 'Revenue']],
        body: revTableData,
        theme: 'grid',
        headStyles: { fillColor: [15, 15, 15], textColor: [255, 255, 255], fontStyle: 'bold' },
        bodyStyles: { fontSize: 9 },
        alternateRowStyles: { fillColor: [245, 245, 245] },
        columnStyles: { 2: { halign: 'right' } },
        margin: { left: margin, right: margin },
      })

      yOffset = (doc as any).lastAutoTable.finalY + 10

      // ── Orders Table (top 20) ──
      if (yOffset > pageHeight - 60) {
        doc.addPage()
        yOffset = margin
      }

      doc.setFontSize(13)
      doc.setFont('helvetica', 'bold')
      doc.text('Recent Orders', margin, yOffset)

      const ordersTableData = orders.slice(0, 30).map(o => [
        o.orderNumber,
        o.type.replace('_', ' '),
        o.status,
        rawFormat(o.totalAmount),
        formatDateStr(o.createdAt),
      ])

      ;(doc as unknown as { autoTable: (options: Record<string, unknown>) => void }).autoTable({
        startY: yOffset + 4,
        head: [['Order #', 'Type', 'Status', 'Amount', 'Date']],
        body: ordersTableData,
        theme: 'grid',
        headStyles: { fillColor: [15, 15, 15], textColor: [255, 255, 255], fontStyle: 'bold' },
        bodyStyles: { fontSize: 8 },
        alternateRowStyles: { fillColor: [245, 245, 245] },
        columnStyles: { 3: { halign: 'right' } },
        margin: { left: margin, right: margin },
      })

      yOffset = (doc as any).lastAutoTable.finalY + 10

      // ── Bills Table (top 20) ──
      if (yOffset > pageHeight - 60) {
        doc.addPage()
        yOffset = margin
      }

      doc.setFontSize(13)
      doc.setFont('helvetica', 'bold')
      doc.text('Recent Bills', margin, yOffset)

      const billsTableData = bills.slice(0, 30).map(b => [
        b.billNumber,
        b.guestName,
        b.type.replace('_', ' '),
        rawFormat(b.totalAmount),
        (b.paymentMethod || 'N/A').replace('_', ' '),
        b.paymentStatus,
      ])

      ;(doc as unknown as { autoTable: (options: Record<string, unknown>) => void }).autoTable({
        startY: yOffset + 4,
        head: [['Bill #', 'Guest', 'Type', 'Total', 'Payment', 'Status']],
        body: billsTableData,
        theme: 'grid',
        headStyles: { fillColor: [15, 15, 15], textColor: [255, 255, 255], fontStyle: 'bold' },
        bodyStyles: { fontSize: 8 },
        alternateRowStyles: { fillColor: [245, 245, 245] },
        columnStyles: { 3: { halign: 'right' } },
        margin: { left: margin, right: margin },
      })

      // ── Footer on each page ──
      const pageCount = doc.getNumberOfPages()
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i)
        doc.setDrawColor(200, 200, 200)
        doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12)
        doc.setTextColor(150, 150, 150)
        doc.setFontSize(7)
        doc.setFont('helvetica', 'normal')
        doc.text(`Generated by HostPro  |  ${dateStr} at ${timeStr}`, margin, pageHeight - 7)
        doc.text(`Page ${i} of ${pageCount}`, pageWidth - margin, pageHeight - 7, { align: 'right' })
      }

      doc.save(`${businessName.replace(/\s+/g, '_')}_Report_${now.toISOString().slice(0, 10)}.pdf`)
      toast.success('PDF report exported successfully')
    } catch (err) {
      console.error('PDF export failed:', err)
      toast.error('Failed to export PDF report')
    } finally {
      setExporting(null)
    }
  }, [bills, orders, businessName, revenueByType, paidBills, totalRevenue, avgBill, dateStr, timeStr, currencySymbol])

  // ─── CSV Export ──────────────────────────────────────────────────────────

  const exportCSV = useCallback(() => {
    setExporting('csv')
    try {
      const BOM = '\uFEFF'
      const esc = (v: string) => {
        if (v.includes(',') || v.includes('"') || v.includes('\n')) {
          return `"${v.replace(/"/g, '""')}"`
        }
        return v
      }

      const rows: string[] = []

      // Bills section
      rows.push(`${businessName} — Bills Report`)
      rows.push(`Generated: ${dateStr} at ${timeStr}`)
      rows.push('')
      rows.push([esc('Bill #'), esc('Guest'), esc('Type'), esc('Subtotal'), esc('Tax'), esc('Discount'), esc('Total'), esc('Payment Method'), esc('Status'), esc('Date')].join(','))
      for (const b of bills) {
        rows.push([esc(b.billNumber), esc(b.guestName), esc(b.type.replace('_', ' ')), b.subtotal.toFixed(2), b.taxAmount.toFixed(2), b.discount.toFixed(2), b.totalAmount.toFixed(2), esc((b.paymentMethod || 'N/A').replace('_', ' ')), esc(b.paymentStatus), esc(formatDateStr(b.createdAt))].join(','))
      }

      rows.push('')
      rows.push('')

      // Orders section
      rows.push(`${businessName} — Orders Report`)
      rows.push('')
      rows.push([esc('Order #'), esc('Type'), esc('Status'), esc('Amount'), esc('Date')].join(','))
      for (const o of orders) {
        rows.push([esc(o.orderNumber), esc(o.type.replace('_', ' ')), esc(o.status), o.totalAmount.toFixed(2), esc(formatDateStr(o.createdAt))].join(','))
      }

      const csvContent = BOM + rows.join('\n')
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${businessName.replace(/\s+/g, '_')}_Report_${now.toISOString().slice(0, 10)}.csv`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)

      toast.success('CSV report exported successfully')
    } catch (err) {
      console.error('CSV export failed:', err)
      toast.error('Failed to export CSV report')
    } finally {
      setExporting(null)
    }
  }, [bills, orders, businessName, dateStr, timeStr])

  // ─── Print ───────────────────────────────────────────────────────────────

  const handlePrint = useCallback(() => {
    injectPrintStyles()
    // Small delay to ensure styles are applied
    requestAnimationFrame(() => {
      window.print()
      // Cleanup after print dialog closes
      setTimeout(removePrintStyles, 1000)
    })
  }, [])

  // ─── Loading State ───────────────────────────────────────────────────────

  if (billsLoading || ordersLoading) {
    return (
      <div className="space-y-6">
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}><CardContent className="p-6"><Skeleton className="h-20 w-full" /></CardContent></Card>
          ))}
        </div>
      </div>
    )
  }

  // ─── Render ──────────────────────────────────────────────────────────────

  if (billsError) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-center py-16">
          <p className="text-sm text-destructive">Failed to load reports data. Please try again.</p>
        </div>
      </div>
    )
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div className="space-y-6">
        {/* Export Toolbar */}
        <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Reports</h2>
            <p className="text-sm text-muted-foreground">Business performance overview and analytics</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportExcel}
                  disabled={exporting !== null}
                  className="gap-1.5"
                >
                  {exporting === 'excel' ? <Loader2 className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4 text-emerald-600" />}
                  <span className="hidden sm:inline">Excel</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Export as Excel (.xlsx)</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportPDF}
                  disabled={exporting !== null}
                  className="gap-1.5"
                >
                  {exporting === 'pdf' ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4 text-rose-600" />}
                  <span className="hidden sm:inline">PDF</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Export as PDF</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportCSV}
                  disabled={exporting !== null}
                  className="gap-1.5"
                >
                  {exporting === 'csv' ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4 text-amber-600" />}
                  <span className="hidden sm:inline">CSV</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Export as CSV</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handlePrint}
                  disabled={exporting !== null}
                  className="gap-1.5"
                >
                  <Printer className="size-4 text-muted-foreground" />
                  <span className="hidden sm:inline">Print</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Print report</TooltipContent>
            </Tooltip>
          </div>
        </div>

        {/* Print Area — everything below is printable */}
        <div id="reports-print-area">
          {/* Print-only header (hidden on screen) */}
          <div className="print-header hidden" aria-hidden="true">
            <h1>{businessName}</h1>
            <p>{reportPeriod} Report — Generated on {dateStr} at {timeStr}</p>
          </div>

          {/* Summary Cards */}
          <div className="print-summary-grid grid grid-cols-2 lg:grid-cols-4 gap-4">
            <SummaryCard icon={DollarSign} label="Total Revenue" value={format(totalRevenue)} color="text-emerald-600" bg="bg-emerald-50 dark:bg-emerald-950/30" />
            <SummaryCard icon={Receipt} label="Total Bills" value={String(bills.length)} color="text-amber-600" bg="bg-amber-50 dark:bg-amber-950/30" />
            <SummaryCard icon={ShoppingCart} label="Total Orders" value={String(orders.length)} color="text-violet-600" bg="bg-violet-50 dark:bg-violet-950/30" />
            <SummaryCard icon={TrendingUp} label="Avg Bill Amount" value={format(avgBill)} color="text-rose-600" bg="bg-rose-50 dark:bg-rose-950/30" />
          </div>

          {/* Charts */}
          <div className="print-chart-grid grid md:grid-cols-2 gap-6">
            <div className="print-chart-section">
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-base">Revenue by Type</CardTitle></CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={revenueTypeData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <RechartsTooltip formatter={(v: number) => format(v)} />
                      <Bar dataKey="value" name="Revenue" radius={[4, 4, 0, 0]}>
                        {revenueTypeData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            <div className="print-chart-section">
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-base">Payment Methods</CardTitle></CardHeader>
                <CardContent>
                  {paymentData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={280}>
                      <PieChart>
                        <Pie data={paymentData} cx="50%" cy="50%" outerRadius={100} paddingAngle={3} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                          {paymentData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                        </Pie>
                        <RechartsTooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : <EmptyState icon={BarChart3} title="No payment data" description="Payment data will appear as bills are created." className="py-4" />}
                </CardContent>
              </Card>
            </div>

            <div className="print-chart-section">
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-base">Order Types</CardTitle></CardHeader>
                <CardContent>
                  {orderTypeData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={280}>
                      <PieChart>
                        <Pie data={orderTypeData} cx="50%" cy="50%" outerRadius={100} paddingAngle={3} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                          {orderTypeData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                        </Pie>
                        <RechartsTooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : <EmptyState icon={ShoppingCart} title="No order data" description="Order data will appear as orders are placed." className="py-4" />}
                </CardContent>
              </Card>
            </div>

            <div className="print-chart-section">
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-base">Orders by Status</CardTitle></CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={orderStatusData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <RechartsTooltip />
                      <Bar dataKey="value" name="Orders" radius={[4, 4, 0, 0]}>
                        {orderStatusData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </TooltipProvider>
  )
}

// ─── Summary Card ───────────────────────────────────────────────────────────

function SummaryCard({ icon: Icon, label, value, color, bg }: {
  icon: React.ElementType; label: string; value: string; color: string; bg: string
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${bg}`}>
            <Icon className={`h-5 w-5 ${color}`} />
          </div>
          <div className="min-w-0">
            <p className="text-2xl font-bold truncate">{value}</p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}