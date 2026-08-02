"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { BookOpen, Clock, FileText, ClipboardCheck, Video, ArrowRight, File, Image } from "lucide-react"
import { toast } from "sonner"

interface DashboardData {
  enrollments: {
    id: string
    progress: number
    course: { 
      id: string
      title: string
      thumbnail: string | null
      teacher: { user: { name: string } }
      materials?: {
        id: string
        title: string
        type: 'VIDEO' | 'PDF' | 'IMAGE'
        url?: string
        file?: string
        duration?: number | null
        module?: string
      }[]
    }
  }[]
  upcomingClasses: { id: string; title: string; scheduledAt: string; course: { title: string } }[]
  pendingAssignments: { id: string; title: string; dueDate: string; course: { title: string } }[]
  recentTests: { id: string; test: { title: string }; score: number; percentage: number }[]
}

export default function StudentDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [expandedCourse, setExpandedCourse] = useState<string | null>(null)

  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/student/dashboard`, { credentials: 'include' })
      .then((res) => res.json())
      .then((res) => {
        if (res.success) setData(res.data)
      })
      .catch(() => toast.error("Failed to load dashboard"))
      .finally(() => setLoading(false))
  }, [])

  const getMaterialIcon = (type: string) => {
    switch(type) {
      case 'VIDEO': return <Video className="w-4 h-4" />
      case 'PDF': return <File className="w-4 h-4" />
      case 'IMAGE': return <Image className="w-4 h-4" />
      default: return <FileText className="w-4 h-4" />
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Student Dashboard</h1>
        <p className="text-slate-500">Welcome back! Here is your learning overview.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "My Courses", value: data?.enrollments?.length ?? 0, icon: BookOpen, color: "text-blue-600 bg-blue-50" },
          { label: "Upcoming Classes", value: data?.upcomingClasses?.length ?? 0, icon: Video, color: "text-purple-600 bg-purple-50" },
          { label: "Assignments Due", value: data?.pendingAssignments?.length ?? 0, icon: FileText, color: "text-orange-600 bg-orange-50" },
          { label: "Tests Taken", value: data?.recentTests?.length ?? 0, icon: ClipboardCheck, color: "text-emerald-600 bg-emerald-50" },
        ].map((stat, i) => (
          <Card key={i}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{stat.label}</CardTitle>
              <div className={`p-2 rounded-lg ${stat.color}`}>
                <stat.icon className="w-4 h-4" />
              </div>
            </CardHeader>
            <CardContent>
              {loading ? <Skeleton className="h-8 w-12" /> : <div className="text-2xl font-bold">{stat.value}</div>}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Continue Learning</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/student/courses">View All</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)
            ) : !data?.enrollments?.length ? (
              <div className="text-center py-8">
                <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm text-slate-500">No enrolled courses yet.</p>
                <Button className="mt-3" size="sm" asChild>
                  <Link href="/student/courses">Browse Courses</Link>
                </Button>
              </div>
            ) : (
              data?.enrollments.slice(0, 5).map((e) => (
                <div key={e.id} className="border rounded-lg p-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 flex-1">
                      <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary font-bold shrink-0">
                        <BookOpen className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm truncate">{e.course.title}</p>
                        <p className="text-xs text-slate-500">{e.course.teacher.user.name}</p>
                        <Progress value={Number(e.progress)} className="h-1.5 mt-1.5" />
                      </div>
                    </div>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      asChild
                      onClick={() => setExpandedCourse(expandedCourse === e.course.id ? null : e.course.id)}
                    >
                      <Link href={`/student/courses/${e.course.id}`}>
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    </Button>
                  </div>
                  
                  {e.course.materials && e.course.materials.length > 0 && (
                    <div className="pt-2 border-t">
                      <button
                        onClick={() => setExpandedCourse(expandedCourse === e.course.id ? null : e.course.id)}
                        className="text-xs font-medium text-slate-600 hover:text-slate-900 mb-2 flex items-center gap-1"
                      >
                        <Video className="w-3 h-3" />
                        Materials ({e.course.materials.length})
                      </button>
                      {expandedCourse === e.course.id && (
                        <div className="space-y-2 pl-5">
                          {e.course.materials.slice(0, 5).map((material) => (
                            <div key={material.id} className="flex items-start gap-2 text-xs">
                              <div className="mt-0.5">
                                {getMaterialIcon(material.type)}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="font-medium text-slate-700 truncate">{material.title}</p>
                                {material.module && <p className="text-slate-500">{material.module}</p>}
                                {material.duration && <p className="text-slate-500">{material.duration} min</p>}
                              </div>
                            </div>
                          ))}
                          {e.course.materials.length > 5 && (
                            <p className="text-xs text-slate-500 pt-1">+{e.course.materials.length - 5} more</p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Upcoming Live Classes</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/student/classes">View All</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)
            ) : !data?.upcomingClasses?.length ? (
              <div className="text-center py-8">
                <Video className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm text-slate-500">No upcoming classes scheduled.</p>
              </div>
            ) : (
              data?.upcomingClasses.slice(0, 5).map((c) => (
                <div key={c.id} className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-purple-100 flex items-center justify-center text-purple-600 shrink-0">
                    <Video className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{c.title}</p>
                    <p className="text-xs text-slate-500">{c.course.title}</p>
                  </div>
                  <div className="flex items-center gap-1 text-xs text-slate-500 shrink-0">
                    <Clock className="w-3 h-3" />
                    {new Date(c.scheduledAt).toLocaleDateString()}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}