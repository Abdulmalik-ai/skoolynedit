"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "sonner"
import { ArrowLeft, BookOpen, Play, Video, FileText, Image, CheckCircle } from "lucide-react"

interface Lesson {
  id: string
  title: string
  type: string
  url: string
  filePath: string | null
  duration: number | null
}

interface Module {
  id: string
  title: string
  order: number
  lessons: Lesson[]
}

interface CourseDetail {
  id: string
  title: string
  description: string
  category: string
  price: number
  is_free: boolean
  rating: number
  total_reviews: number  // Using snake_case to match backend
  thumbnail: string | null
  teacher: { user: { name: string } }
  modules: Module[]
  enrollments: number
  isEnrolled?: boolean
}

export default function StudentCourseDetailPage() {
  const { id } = useParams() as { id: string }
  const [course, setCourse] = useState<CourseDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [enrolling, setEnrolling] = useState(false)
  const [activeVideo, setActiveVideo] = useState<string | null>(null)

  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/student/courses?id=${id}`, { credentials: 'include' })
      .then((r) => r.json())
      .then((res) => {
        if (res.success) setCourse(res.data)
      })
      .catch(() => toast.error("Failed to load course"))
      .finally(() => setLoading(false))
  }, [id])

  const handleEnroll = async () => {
    setEnrolling(true)
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/payments/initialize`, { 
        credentials: 'include', 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: id }),
      })
      
      if (!res.ok) {
        toast.error(`Error: ${res.status}`)
        return
      }
      
      const data = await res.json()
      
      if (!data.success) {
        toast.error(data.message || "Enrollment failed")
        return
      }
      
      if (data.isFree) {
        toast.success("Enrolled successfully!")
        setCourse((prev) => prev ? { ...prev, isEnrolled: true } : prev)
      } else if (data.data?.authorization_url) {
        window.location.href = data.data.authorization_url
      } else {
        toast.error("Invalid payment response")
      }
    } catch (error) {
      console.error("Enrollment error:", error)
      toast.error(error instanceof Error ? error.message : "Enrollment failed")
    } finally {
      setEnrolling(false)
    }
  }

  const getLessonIcon = (type: string) => {
    if (type === "VIDEO") return <Video className="w-4 h-4 text-blue-500" />
    if (type === "PDF") return <FileText className="w-4 h-4 text-red-500" />
    if (type === "IMAGE") return <Image className="w-4 h-4 text-green-500" />
    return <FileText className="w-4 h-4 text-gray-500" />
  }

  if (loading) return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-64" />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <Skeleton className="h-96 w-full" />
        </div>
        <div><Skeleton className="h-64 w-full" /></div>
      </div>
    </div>
  )
  
  if (!course) return (
    <div className="text-center py-12">
      <p className="text-slate-500">Course not found.</p>
      <Button asChild className="mt-4">
        <Link href="/student/courses">Back to Courses</Link>
      </Button>
    </div>
  )

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/student/courses">
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </Button>
        <h1 className="text-2xl font-bold">{course.title}</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          {activeVideo ? (
            <div className="rounded-xl overflow-hidden bg-black aspect-video">
              <video src={activeVideo} controls className="w-full h-full" />
            </div>
          ) : (
            <div className="rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 aspect-video flex items-center justify-center">
              {course.thumbnail ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={course.thumbnail} alt={course.title} className="w-full h-full object-cover" />
              ) : (
                <BookOpen className="w-16 h-16 text-slate-300" />
              )}
            </div>
          )}

          <p className="text-slate-600 dark:text-slate-300">{course.description}</p>

          <div className="flex items-center gap-3 flex-wrap">
            <Badge>{course.category}</Badge>
            <div className="flex items-center gap-1 text-sm">
              ⭐ {course.rating} ({course.total_reviews} reviews)  {/* Fixed: total_reviews */}
            </div>
            <div className="flex items-center gap-1 text-sm">
              👥 {course.enrollments} students
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-xl font-semibold">Course Content</h2>
            {course.modules.length === 0 ? (
              <p className="text-slate-500">No modules available yet.</p>
            ) : (
              course.modules.map((mod) => (
                <Card key={mod.id}>
                  <CardHeader>
                    <CardTitle className="text-base">
                      Module {mod.order}: {mod.title}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {mod.lessons.length === 0 ? (
                      <p className="text-sm text-slate-500">No lessons in this module</p>
                    ) : (
                      mod.lessons.map((lesson) => (
                        <div 
                          key={lesson.id} 
                          className="flex items-center gap-3 p-2 bg-slate-50 dark:bg-slate-800 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                        >
                          {getLessonIcon(lesson.type)}
                          <span className="text-sm flex-1">{lesson.title}</span>
                          {lesson.type === "VIDEO" && (lesson.url || lesson.filePath) && (
                            <Button 
                              size="sm" 
                              variant="outline" 
                              onClick={() => setActiveVideo(lesson.url || lesson.filePath || '')}
                            >
                              <Play className="w-3 h-3 mr-1" /> Watch
                            </Button>
                          )}
                          {lesson.type !== "VIDEO" && (lesson.url || lesson.filePath) && (
                            <Button size="sm" variant="outline" asChild>
                              <Link href={lesson.url || lesson.filePath || '#'} target="_blank">
                                Open
                              </Link>
                            </Button>
                          )}
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>

        <div>
          <Card className="sticky top-4">
            <CardContent className="p-6 space-y-4">
              <div className="text-3xl font-bold">
                {course.is_free ? "Free" : `₦${course.price.toLocaleString()}`}
              </div>
              <div className="space-y-2">
                <p className="text-sm text-slate-500">Instructor: {course.teacher.user.name}</p>
                <p className="text-xs text-slate-400">Access to all modules and lessons</p>
              </div>
              {course.isEnrolled ? (
                <Button className="w-full" disabled>
                  <CheckCircle className="w-4 h-4 mr-2" /> Enrolled
                </Button>
              ) : (
                <Button 
                  className="w-full" 
                  onClick={handleEnroll} 
                  disabled={enrolling}
                >
                  {enrolling ? (
                    "Processing..."
                  ) : course.is_free ? (
                    "Enroll Free"
                  ) : (
                    `Enroll Now - ₦${course.price.toLocaleString()}`
                  )}
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}