"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Input } from "@/components/ui/input"
import { Search, BookOpen, Users } from "lucide-react"
import { toast } from "sonner"

interface CourseWithDetails {
  id: string
  title: string
  description: string
  category: string
  price: number
  is_free: boolean
  rating: number
  total_reviews: number
  thumbnail: string | null
  teacher: { user: { name: string; avatar: string | null } }
  enrollments_count: number
  isEnrolled: boolean
}

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format(amount)
}

export default function StudentCoursesPage() {
  const [courses, setCourses] = useState<CourseWithDetails[]>([])
  const [filteredCourses, setFilteredCourses] = useState<CourseWithDetails[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("all")

  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/student/courses`, { credentials: 'include' })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setCourses(data.data)
          setFilteredCourses(data.data)
        } else {
          toast.error(data.message || "Failed to load courses")
        }
      })
      .catch(() => toast.error("Failed to load courses"))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    let filtered = courses
    
    if (searchTerm) {
      filtered = filtered.filter(course => 
        course.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        course.description.toLowerCase().includes(searchTerm.toLowerCase())
      )
    }
    
    if (selectedCategory !== "all") {
      filtered = filtered.filter(course => course.category === selectedCategory)
    }
    
    setFilteredCourses(filtered)
  }, [searchTerm, selectedCategory, courses])

  // Fixed: Convert Set to Array properly
  const uniqueCategories = Array.from(new Set(courses.map(c => c.category)))
  const categories = ["all", ...uniqueCategories]

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-10 w-64" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...Array(6)].map((_, i) => (
            <Card key={i} className="overflow-hidden">
              <Skeleton className="h-48 w-full" />
              <CardHeader><Skeleton className="h-6 w-3/4" /></CardHeader>
              <CardContent><Skeleton className="h-4 w-full" /></CardContent>
              <CardFooter><Skeleton className="h-10 w-full" /></CardFooter>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-2xl font-bold tracking-tight">All Courses</h1>
        <div className="flex gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search courses..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8"
            />
          </div>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="border rounded-md px-3 py-1 text-sm bg-background"
          >
            {categories.map(cat => (
              <option key={cat} value={cat}>
                {cat === "all" ? "All Categories" : cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filteredCourses.length === 0 ? (
        <div className="text-center py-12">
          <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500">No courses found</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCourses.map((course) => (
            <Card key={course.id} className="overflow-hidden hover:shadow-lg transition-shadow">
              <div className="relative h-48 bg-slate-100">
                {course.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={course.thumbnail}
                    alt={course.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <BookOpen className="w-12 h-12 text-slate-300" />
                  </div>
                )}
                <Badge className="absolute top-2 right-2 bg-white/90 text-slate-900">
                  {course.is_free ? "Free" : formatCurrency(Number(course.price))}
                </Badge>
                {course.isEnrolled && (
                  <Badge className="absolute top-2 left-2 bg-green-500 text-white">
                    Enrolled
                  </Badge>
                )}
              </div>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Badge variant="secondary" className="mb-2">
                      {course.category}
                    </Badge>
                    <h3 className="font-semibold text-lg line-clamp-1">{course.title}</h3>
                  </div>
                  <div className="flex items-center gap-1 text-sm">
                    ⭐ {course.rating} ({course.total_reviews})
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2">
                  {course.description}
                </p>
                <div className="flex items-center gap-3 mt-3 text-xs text-slate-500">
                  <div className="flex items-center gap-1">
                    <Users className="w-3 h-3" />
                    {course.enrollments_count} students
                  </div>
                  <div>👨‍🏫 {course.teacher.user.name}</div>
                </div>
              </CardContent>
              <CardFooter>
                <Button asChild className="w-full" variant={course.isEnrolled ? "outline" : "default"}>
                  <Link href={`/student/courses/${course.id}`}>
                    {course.isEnrolled ? "Continue Learning" : "View Course"}
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}