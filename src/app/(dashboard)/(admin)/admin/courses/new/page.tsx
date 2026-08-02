"use client"

import { useState, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { ArrowLeft, Upload, Image } from "lucide-react"

interface TeacherProfile {
  id: string
  user: { name: string }
}

export default function NewCoursePage() {
  const router = useRouter()
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [category, setCategory] = useState("")
  const [price, setPrice] = useState("")
  const [isFree, setIsFree] = useState(false)
  const [freeUntil, setFreeUntil] = useState("")
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null)
  const [duration, setDuration] = useState("")
  const [teachers, setTeachers] = useState<TeacherProfile[]>([])
  const [selectedTeacher, setSelectedTeacher] = useState("")
  const [loading, setLoading] = useState(false)
  const [teachersLoading, setTeachersLoading] = useState(true)
  const [teachersError, setTeachersError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [thumbPreview, setThumbPreview] = useState("")

  useEffect(() => {
    const fetchTeachers = async () => {
      try {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/teachers?status=APPROVED`, { credentials: 'include' })
        if (!response.ok) {
          console.error('Teachers API error:', response.status, response.statusText)
          setTeachersError(`API Error: ${response.status}`)
          return
        }
        const res = await response.json()
        console.log('Teachers response:', res)
        if (res.success) {
          setTeachers(res.data)
          setTeachersError(null)
          if (res.data.length === 0) {
            console.warn('No approved teachers found')
            setTeachersError('No approved teachers available. Please approve teachers first.')
          }
        } else {
          console.error('Teachers request failed:', res.message)
          setTeachersError(res.message || 'Failed to load teachers')
        }
      } catch (err) {
        console.error('Teachers fetch error:', err)
        setTeachersError(err instanceof Error ? err.message : 'Failed to load teachers')
      } finally {
        setTeachersLoading(false)
      }
    }
    fetchTeachers()
  }, [])

  const handleThumbnailSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    
    // Set the file
    setThumbnailFile(file)
    
    // Create preview
    const reader = new FileReader()
    reader.onload = (event) => {
      setThumbPreview(event.target?.result as string)
    }
    reader.readAsDataURL(file)
    toast.success("Thumbnail selected")
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title || !description || !category || !selectedTeacher) {
      if (!selectedTeacher) return toast.error("Please select a teacher. If none are available, approve pending teachers first.")
      return toast.error("Fill all required fields")
    }
    setLoading(true)
    try {
      // Create FormData to handle file upload
      const formData = new FormData()
      formData.append("title", title)
      formData.append("description", description)
      formData.append("category", category)
      formData.append("price", String(Number(price) || 0))
      formData.append("is_free", String(isFree))
      formData.append("free_until", freeUntil || "")
      formData.append("duration", String(Number(duration) || 0))
      formData.append("teacherId", selectedTeacher)
      formData.append("is_published", "true")
      
      // Append thumbnail file if selected
      if (thumbnailFile) {
        formData.append("thumbnail", thumbnailFile)
      }
      
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/admin/courses`, { 
        credentials: 'include', 
        method: "POST",
        body: formData,
      })
      const data = await res.json()
      if (data.success) {
        toast.success("Course created successfully")
        router.push("/admin/courses")
      } else toast.error(data.message || "Failed to create course")
    } catch (err) { 
      console.error("Error:", err)
      toast.error("Failed to create course") 
    }
    finally { setLoading(false) }
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" asChild><Link href="/admin/courses"><ArrowLeft className="w-4 h-4" /></Link></Button>
        <h1 className="text-2xl font-bold">Create New Course</h1>
      </div>
      <Card>
        <CardContent className="p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input placeholder="Course Title" value={title} onChange={(e) => setTitle(e.target.value)} required />
            <Textarea placeholder="Description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} required />
            <Input placeholder="Category" value={category} onChange={(e) => setCategory(e.target.value)} required />
            <div className="space-y-2">
              {teachersError && (
                <div className="bg-yellow-50 border border-yellow-200 text-yellow-700 text-sm px-3 py-2 rounded">
                  {teachersError}
                </div>
              )}
              <Select value={selectedTeacher} onValueChange={setSelectedTeacher} disabled={teachersLoading || teachers.length === 0}>
                <SelectTrigger><SelectValue placeholder={teachersLoading ? "Loading teachers..." : (teachers.length === 0 ? "No teachers available" : "Select Teacher")} /></SelectTrigger>
                <SelectContent>
                  {teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.user.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-3">
              <Switch checked={isFree} onCheckedChange={setIsFree} />
              <Label>Free Course</Label>
            </div>
            {!isFree && (
              <>
                <Input type="number" placeholder="Price (NGN)" value={price} onChange={(e) => setPrice(e.target.value)} />
                <div className="space-y-1">
                  <Label>Free Until (optional)</Label>
                  <Input type="date" value={freeUntil} onChange={(e) => setFreeUntil(e.target.value)} />
                  <p className="text-xs text-slate-500">Leave empty if always paid. Set date to make free until that date.</p>
                </div>
              </>
            )}
            <Input type="number" placeholder="Duration (hours)" value={duration} onChange={(e) => setDuration(e.target.value)} />
            <div className="space-y-2">
              <Label>Thumbnail</Label>
              <div className="flex items-center gap-3">
                {thumbPreview && <img src={thumbPreview} alt="Thumbnail" className="w-20 h-20 object-cover rounded border" />}
                <input type="file" ref={fileRef} accept="image/*" className="hidden" onChange={handleThumbnailSelect} />
                <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}><Upload className="w-4 h-4 mr-2" /> Upload Thumbnail</Button>
              </div>
            </div>
            <Button type="submit" disabled={loading} className="w-full">{loading ? "Creating..." : "Create Course"}</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
