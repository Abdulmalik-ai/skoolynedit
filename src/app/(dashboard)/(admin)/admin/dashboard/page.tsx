"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Users, BookOpen, CreditCard, Activity, TrendingUp, UserCheck, Clock, DollarSign, GraduationCap } from "lucide-react"

interface AnalyticsData {
  total_users: number
  total_students: number
  total_teachers: number
  total_courses: number
  total_enrollments: number
  total_payments: number
  total_revenue: number
  active_classes: number
  pending_teachers: number
  completion_rate: number
  recent_signups: number
  monthly_revenue: Record<string, number>
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/analytics`, { credentials: 'include' })
        if (!response.ok) {
          console.error('Analytics API error:', response.status)
          setError(`API Error: ${response.status}`)
          return
        }
        const res = await response.json()
        console.log('Analytics data:', res)
        if (res.success) {
          setData(res.data)
          setError(null)
        } else {
          console.error('Analytics failed:', res.message)
          setError(res.message || 'Failed to load analytics')
        }
      } catch (err) {
        console.error('Analytics error:', err)
        setError(err instanceof Error ? err.message : 'Failed to load analytics')
      } finally {
        setLoading(false)
      }
    }
    fetchAnalytics()
  }, [])

  const stats = [
    { 
      label: "Total Users", 
      value: data?.total_users ?? 0, 
      icon: Users, 
      color: "text-blue-600",
      bg: "bg-blue-50 dark:bg-blue-900/20",
      trend: "+12%",
      trendUp: true
    },
    { 
      label: "Students", 
      value: data?.total_students ?? 0, 
      icon: UserCheck, 
      color: "text-emerald-600",
      bg: "bg-emerald-50 dark:bg-emerald-900/20",
      trend: "+8%",
      trendUp: true
    },
    { 
      label: "Teachers", 
      value: data?.total_teachers ?? 0, 
      icon: TrendingUp, 
      color: "text-orange-600",
      bg: "bg-orange-50 dark:bg-orange-900/20",
      trend: "+5%",
      trendUp: true
    },
    { 
      label: "Courses", 
      value: data?.total_courses ?? 0, 
      icon: BookOpen, 
      color: "text-purple-600",
      bg: "bg-purple-50 dark:bg-purple-900/20",
      trend: "+3",
      trendUp: true
    },
    { 
      label: "Enrollments", 
      value: data?.total_enrollments ?? 0, 
      icon: Activity, 
      color: "text-cyan-600",
      bg: "bg-cyan-50 dark:bg-cyan-900/20",
      trend: "+15%",
      trendUp: true
    },
    { 
      label: "Revenue", 
      value: data ? `₦${(data.total_revenue || 0).toLocaleString()}` : "₦0", 
      icon: DollarSign, 
      color: "text-green-600",
      bg: "bg-green-50 dark:bg-green-900/20",
      trend: "+22%",
      trendUp: true
    },
    { 
      label: "Active Classes", 
      value: data?.active_classes ?? 0, 
      icon: Clock, 
      color: "text-red-600",
      bg: "bg-red-50 dark:bg-red-900/20",
      trend: "4 today",
      trendUp: true
    },
    { 
      label: "Pending Teachers", 
      value: data?.pending_teachers ?? 0, 
      icon: GraduationCap, 
      color: "text-yellow-600",
      bg: "bg-yellow-50 dark:bg-yellow-900/20",
      trend: "Needs review",
      trendUp: false
    },
  ]

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">Admin Dashboard</h1>
        <p className="text-slate-500 dark:text-slate-400">Overview of platform activity and metrics.</p>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 px-4 py-3 rounded-xl">
          <p className="font-medium">Error loading dashboard:</p>
          <p className="text-sm">{error}</p>
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat, i) => (
          <Card key={i} className="relative overflow-hidden group hover:shadow-lg transition-all duration-300">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-sm font-medium text-slate-600 dark:text-slate-400">{stat.label}</CardTitle>
              <div className={`p-2.5 rounded-xl ${stat.bg} ${stat.color} group-hover:scale-110 transition-transform duration-300`}>
                <stat.icon className="w-5 h-5" />
              </div>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-9 w-24" />
              ) : (
                <>
                  <div className="text-3xl font-bold text-slate-900 dark:text-white mb-2">{stat.value}</div>
                  <div className={`text-xs font-medium ${stat.trendUp ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {stat.trend}
                  </div>
                </>
              )}
            </CardContent>
            {/* Gradient accent */}
            <div className={`absolute bottom-0 left-0 right-0 h-1 ${stat.bg.replace('bg-', 'bg-gradient-to-r from-').replace('/20', '')} to-transparent opacity-0 group-hover:opacity-100 transition-opacity`} />
          </Card>
        ))}
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly Revenue Chart */}
        <Card className="lg:col-span-2 hover:shadow-lg transition-shadow duration-300">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-xl font-semibold">Monthly Revenue</CardTitle>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Payment trends over time</p>
              </div>
              <div className="p-2.5 rounded-xl bg-green-50 dark:bg-green-900/20 text-green-600">
                <CreditCard className="w-5 h-5" />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-64 w-full" />
            ) : data?.monthly_revenue && Object.keys(data.monthly_revenue).length > 0 ? (
              <div className="space-y-3">
                {Object.entries(data.monthly_revenue)
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([month, amount]) => {
                    const percentage = Math.min((amount / (data.total_revenue || 1)) * 100, 100)
                    return (
                      <div key={month} className="group">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{month}</span>
                          <span className="text-sm font-bold text-slate-900 dark:text-white">₦{amount.toLocaleString()}</span>
                        </div>
                        <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-gradient-to-r from-blue-500 to-blue-600 rounded-full transition-all duration-500 group-hover:from-blue-600 group-hover:to-blue-700"
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-slate-500">
                <DollarSign className="w-12 h-12 mb-3 opacity-30" />
                <p className="text-sm">No revenue data yet.</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Completion Rate */}
        <Card className="hover:shadow-lg transition-shadow duration-300">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-xl font-semibold">Completion Rate</CardTitle>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Student success metric</p>
              </div>
              <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-900/20 text-purple-600">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-48 w-48 rounded-full mx-auto" />
            ) : (
              <div className="flex flex-col items-center gap-6">
                <div className="relative w-44 h-44">
                  {/* Outer ring */}
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                    <circle 
                      cx="50" 
                      cy="50" 
                      r="42" 
                      fill="none" 
                      stroke="#e2e8f0" 
                      strokeWidth="8"
                      className="dark:stroke-slate-700"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      fill="none"
                      stroke="url(#gradient)"
                      strokeWidth="8"
                      strokeDasharray={`${(data?.completion_rate || 0) * 2.64} 264`}
                      strokeLinecap="round"
                      className="transition-all duration-1000 ease-out"
                    />
                    <defs>
                      <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#3b82f6" />
                        <stop offset="100%" stopColor="#8b5cf6" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-4xl font-bold text-slate-900 dark:text-white">{data?.completion_rate ?? 0}%</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">completed</span>
                  </div>
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400 text-center">
                  Of enrolled students complete their courses
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
