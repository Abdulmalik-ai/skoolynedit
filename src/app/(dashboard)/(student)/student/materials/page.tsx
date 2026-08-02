"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "sonner"
import { PlayCircle, FileText, Download, Search, ChevronDown, ChevronUp, Video, X } from "lucide-react"
import Link from "next/link"

interface Lesson {
  id: string
  title: string
  type: string
  url?: string
  file_url?: string
  duration?: number
}

interface ModuleWithLessons {
  id: string
  title: string
  order: number
  lessons: Lesson[]
}

interface CourseData {
  id: string
  title: string
  description?: string
  thumbnail?: string
  modules: ModuleWithLessons[]
}

export default function StudentMaterialsPage() {
  const [courses, setCourses] = useState<CourseData[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [expandedModules, setExpandedModules] = useState<Set<string>>(new Set())
  const [selectedVideo, setSelectedVideo] = useState<Lesson | null>(null)
  const [showVideoModal, setShowVideoModal] = useState(false)

  useEffect(() => {
    fetchMaterials()
  }, [])

  const fetchMaterials = async () => {
    setLoading(true)
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
      console.log('Fetching materials from:', `${apiUrl}/api/student/enrollments`)
      
      const res = await fetch(`${apiUrl}/api/student/enrollments`, { 
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        }
      })
      
      console.log('Materials response status:', res.status)
      
      if (!res.ok) {
        console.error('Materials API error:', res.status, res.statusText)
        toast.error(`Failed to load materials (${res.status})`)
        setCourses([])
        setLoading(false)
        return
      }
      
      const data = await res.json()
      console.log('Materials data:', data)
      
      if (data.success && Array.isArray(data.data) && data.data.length > 0) {
        // Data is already organized by course with modules
        setCourses(data.data)
        // Expand first module by default for each course
        const firstModules = new Set<string>()
        data.data.forEach((course: CourseData) => {
          if (course.modules && course.modules.length > 0) {
            firstModules.add(`${course.id}-${course.modules[0].id}`)
          }
        })
        setExpandedModules(firstModules)
      } else if (data.success && Array.isArray(data.data)) {
        // No enrollments yet
        setCourses([])
      } else {
        console.error('Unexpected data format:', data)
        toast.error("Unexpected response format")
        setCourses([])
      }
    } catch (err) {
      console.error("Error fetching materials:", err)
      toast.error("Failed to load materials. Please try again.")
      setCourses([])
    } finally {
      setLoading(false)
    }
  }

  const toggleModule = (courseId: string, moduleId: string) => {
    const key = `${courseId}-${moduleId}`
    const newExpanded = new Set(expandedModules)
    if (newExpanded.has(key)) {
      newExpanded.delete(key)
    } else {
      newExpanded.add(key)
    }
    setExpandedModules(newExpanded)
  }

  const filterLessons = (lessons: Lesson[]) => {
    return lessons.filter(lesson =>
      lesson.title.toLowerCase().includes(search.toLowerCase())
    )
  }

  const getFileIcon = (type: string) => {
    if (type === "VIDEO") return <Video className="w-5 h-5 text-red-500" />
    if (type === "PDF") return <FileText className="w-5 h-5 text-blue-500" />
    return <FileText className="w-5 h-5 text-slate-500" />
  }

  const isYoutubeUrl = (url: string) => {
    return url && (url.includes('youtube.com') || url.includes('youtu.be') || url.includes('youtube'))
  }

  const isVideoFile = (url: string) => {
    if (!url) return false
    const videoExtensions = ['.mp4', '.webm', '.mov', '.avi', '.mkv', '.flv', '.wmv']
    return videoExtensions.some(ext => url.toLowerCase().includes(ext))
  }

  const getEmbedUrl = (url: string) => {
    if (!url) return ''
    // Handle YouTube URLs
    if (url.includes('youtube.com/watch')) {
      const videoId = url.split('v=')[1]?.split('&')[0]
      return `https://www.youtube.com/embed/${videoId}`
    }
    if (url.includes('youtu.be')) {
      const videoId = url.split('youtu.be/')[1]?.split('?')[0]
      return `https://www.youtube.com/embed/${videoId}`
    }
    // Return as-is if it's already an embed URL or direct video file
    return url
  }

  // Filter courses that have lessons matching search
  const filteredCourses = courses
    .map(course => ({
      ...course,
      modules: course.modules
        .map(module => ({
          ...module,
          lessons: filterLessons(module.lessons),
        }))
        .filter(module => module.lessons.length > 0),
    }))
    .filter(course => course.modules.length > 0)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Course Materials & Videos</h1>
        <p className="text-slate-500 mt-1">Access all course videos and materials organized by module and topic.</p>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <Input
          placeholder="Search materials..."
          className="pl-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="grid gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-6 w-1/3" />
              </CardHeader>
              <CardContent className="space-y-3">
                {Array.from({ length: 2 }).map((_, j) => (
                  <Skeleton key={j} className="h-12 w-full" />
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : filteredCourses.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <div className="text-slate-500 space-y-2">
              <Video className="w-12 h-12 mx-auto opacity-50" />
              <p className="font-medium">No materials found</p>
              <p className="text-sm">
                {search ? 'No materials match your search.' : 'Enroll in courses to access their materials and videos.'}
              </p>
              {!search && (
                <Button asChild variant="outline" className="mt-4">
                  <Link href="/student/courses">Browse Courses</Link>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {filteredCourses.map((course) => (
            <Card key={course.id} className="overflow-hidden">
              <CardHeader className="bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-800 dark:to-slate-900">
                <CardTitle className="text-lg">
                  <Link href={`/student/courses/${course.id}`} className="hover:underline text-primary">
                    {course.title}
                  </Link>
                </CardTitle>
                {course.description && (
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{course.description}</p>
                )}
              </CardHeader>
              <CardContent className="p-0">
                <div className="space-y-0 divide-y">
                  {course.modules.map((module) => {
                    const moduleKey = `${course.id}-${module.id}`
                    const isExpanded = expandedModules.has(moduleKey)
                    
                    return (
                      <div key={module.id} className="hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors">
                        <button
                          onClick={() => toggleModule(course.id, module.id)}
                          className="w-full flex items-center justify-between p-4 text-left"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                              <span className="text-sm font-semibold text-primary">{module.order + 1}</span>
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900 dark:text-white">{module.title}</p>
                              <p className="text-xs text-slate-500">
                                {module.lessons.length} {module.lessons.length === 1 ? 'item' : 'items'}
                              </p>
                            </div>
                          </div>
                          {isExpanded ? (
                            <ChevronUp className="w-5 h-5 text-slate-400" />
                          ) : (
                            <ChevronDown className="w-5 h-5 text-slate-400" />
                          )}
                        </button>
                        
                        {isExpanded && (
                          <div className="bg-slate-50 dark:bg-slate-900 px-4 py-3 space-y-2 border-t">
                            {module.lessons.map((lesson) => (
                              <div
                                key={lesson.id}
                                className="flex items-center justify-between p-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
                              >
                                <div className="flex items-center gap-3 flex-1">
                                  {getFileIcon(lesson.type)}
                                  <div className="flex-1 min-w-0">
                                    <p className="font-medium text-sm truncate text-slate-900 dark:text-white">{lesson.title}</p>
                                    {lesson.duration && (
                                      <p className="text-xs text-slate-500">
                                        <span className="inline-flex items-center gap-1">
                                          ⏱️ {lesson.duration} min
                                        </span>
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <div className="flex gap-2 ml-2">
                                  {lesson.file_url && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      asChild
                                      title="Download material"
                                    >
                                      <a href={lesson.file_url} download target="_blank" rel="noopener noreferrer">
                                        <Download className="w-4 h-4" />
                                      </a>
                                    </Button>
                                  )}
                                  {lesson.url && (
                                    <Button
                                      size="sm"
                                      className="bg-red-600 hover:bg-red-700"
                                      onClick={() => {
                                        setSelectedVideo(lesson)
                                        setShowVideoModal(true)
                                      }}
                                      title="Watch video"
                                    >
                                      <PlayCircle className="w-4 h-4 mr-1" />
                                      Watch
                                    </Button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Video Modal */}
      {showVideoModal && selectedVideo && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <Card className="w-full max-w-4xl">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>{selectedVideo.title}</CardTitle>
              <button 
                onClick={() => {
                  setShowVideoModal(false)
                  setSelectedVideo(null)
                }}
                className="text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="relative w-full bg-black rounded-lg overflow-hidden" style={{ paddingBottom: '56.25%' }}>
                {selectedVideo.url && isYoutubeUrl(selectedVideo.url) ? (
                  <iframe
                    src={getEmbedUrl(selectedVideo.url)}
                    title={selectedVideo.title}
                    className="absolute inset-0 w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : selectedVideo.url && isVideoFile(selectedVideo.url) ? (
                  <video
                    src={selectedVideo.url}
                    controls
                    className="absolute inset-0 w-full h-full"
                    style={{ display: 'block' }}
                  />
                ) : selectedVideo.url ? (
                  <iframe
                    src={selectedVideo.url}
                    title={selectedVideo.title}
                    className="absolute inset-0 w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-white">
                    <div className="text-center">
                      <Video className="w-12 h-12 mx-auto mb-2 opacity-50" />
                      <p>No video URL available</p>
                    </div>
                  </div>
                )}
              </div>
              {selectedVideo.duration && (
                <p className="text-sm text-slate-600">
                  Duration: {selectedVideo.duration} minutes
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
