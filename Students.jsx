import { useMemo, useState } from 'react'
import {
    IconDownload,
    IconEdit,
    IconEye,
    IconPlus,
    IconRefresh,
    IconSearch,
    IconStudents,
    IconTrash,
} from '../components/Icons'
import { Avatar, Badge, ConfirmDialog, EmptyState, exportToCsv, Modal } from '../components/UI'
import { useEduTrack } from '../context/EduTrackContext'
import { calculateGrade } from '../data/seedData'

const EMPTY_FORM = {
    name: '',
    email: '',
    studentClass: 'JSS 1',
    gender: 'Female',
    guardianPhone: '',
    status: 'Active',
    enrollmentDate: new Date().toISOString().slice(0, 10),
}

const STATUS_BADGE = {
    Active: 'success',
    Suspended: 'danger',
    Graduated: 'info',
}

export default function Students() {
    const {
        students,
        classes,
        subjects,
        results,
        attendance,
        apiStatus,
        syncStudentsWithApi,
        seedDemoStudentsToApi,
        addStudentRecord,
        updateStudentRecord,
        deleteStudentRecord,
    } = useEduTrack()

    const [search, setSearch] = useState('')
    const [classFilter, setClassFilter] = useState('All')
    const [statusFilter, setStatusFilter] = useState('All')
    const [sortBy, setSortBy] = useState('name')
    const [sortDir, setSortDir] = useState('asc')

    const [modalOpen, setModalOpen] = useState(false)
    const [editingStudent, setEditingStudent] = useState(null)
    const [form, setForm] = useState(EMPTY_FORM)
    const [formErrors, setFormErrors] = useState({})
    const [saving, setSaving] = useState(false)

    const [viewingStudent, setViewingStudent] = useState(null)
    const [deletingStudent, setDeletingStudent] = useState(null)

    const classOptions = useMemo(() => classes.map((c) => c.name), [classes])
    const hasActiveFilters = search.trim() !== '' || classFilter !== 'All' || statusFilter !== 'All'

    const clearFilters = () => {
        setSearch('')
        setClassFilter('All')
        setStatusFilter('All')
    }

    const filteredStudents = useMemo(() => {
        const q = search.trim().toLowerCase()
        const list = students.filter((s) => {
            const matchesSearch =
                !q ||
                s.name.toLowerCase().includes(q) ||
                s.email.toLowerCase().includes(q) ||
                (s.admissionNo || '').toLowerCase().includes(q)
            const matchesClass = classFilter === 'All' || s.studentClass === classFilter
            const matchesStatus = statusFilter === 'All' || s.status === statusFilter
            return matchesSearch && matchesClass && matchesStatus
        })

        list.sort((a, b) => {
            const valA = String(a[sortBy] || '').toLowerCase()
            const valB = String(b[sortBy] || '').toLowerCase()
            if (valA < valB) return sortDir === 'asc' ? -1 : 1
            if (valA > valB) return sortDir === 'asc' ? 1 : -1
            return 0
        })

        return list
    }, [students, search, classFilter, statusFilter, sortBy, sortDir])

    const toggleSort = (col) => {
        if (sortBy === col) {
            setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
        } else {
            setSortBy(col)
            setSortDir('asc')
        }
    }

    const updateField = (field, value) => {
        setForm((prev) => ({ ...prev, [field]: value }))
        if (formErrors[field]) {
            setFormErrors((prev) => ({ ...prev, [field]: '' }))
        }
    }

    const validateForm = () => {
        const errors = {}
        const trimmedName = form.name.trim()
        const trimmedEmail = form.email.trim()
        const trimmedPhone = form.guardianPhone.trim()

        if (!trimmedName) {
            errors.name = 'Full name is required.'
        } else if (trimmedName.length < 2) {
            errors.name = 'Full name must be at least 2 characters.'
        }

        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
        if (!trimmedEmail) {
            errors.email = 'Email address is required.'
        } else if (!emailPattern.test(trimmedEmail)) {
            errors.email = 'Enter a valid email address (e.g. student@edutrack.edu).'
        } else {
            const duplicate = students.some(
                (s) =>
                    s.email.toLowerCase() === trimmedEmail.toLowerCase() &&
                    s.id !== editingStudent?.id
            )
            if (duplicate) {
                errors.email = 'Another student is already registered with this email.'
            }
        }

        if (!form.studentClass) {
            errors.studentClass = 'Please select a class.'
        }

        if (trimmedPhone && trimmedPhone !== '—') {
            const digitsOnly = trimmedPhone.replace(/\D/g, '')
            if (!/^[+\d\s()-]+$/.test(trimmedPhone) || digitsOnly.length < 7) {
                errors.guardianPhone = 'Enter a valid phone number (at least 7 digits).'
            }
        }

        if (!form.enrollmentDate) {
            errors.enrollmentDate = 'Enrollment date is required.'
        }

        return errors
    }

    const openAddModal = () => {
        setEditingStudent(null)
        setFormErrors({})
        setForm({
            ...EMPTY_FORM,
            studentClass: classOptions[0] || 'JSS 1',
            enrollmentDate: new Date().toISOString().slice(0, 10),
        })
        setModalOpen(true)
    }

    const openEditModal = (student) => {
        setEditingStudent(student)
        setFormErrors({})
        setForm({
            name: student.name || '',
            email: student.email || '',
            studentClass: student.studentClass || classOptions[0] || 'JSS 1',
            gender: student.gender || 'Female',
            guardianPhone: student.guardianPhone && student.guardianPhone !== '—' ? student.guardianPhone : '',
            status: student.status || 'Active',
            enrollmentDate: student.enrollmentDate || new Date().toISOString().slice(0, 10),
        })
        setModalOpen(true)
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        const errors = validateForm()
        if (Object.keys(errors).length > 0) {
            setFormErrors(errors)
            return
        }

        const cleanPayload = {
            ...form,
            name: form.name.trim(),
            email: form.email.trim(),
            guardianPhone: form.guardianPhone.trim() || '—',
        }

        setSaving(true)
        try {
            if (editingStudent) {
                await updateStudentRecord(editingStudent.id, cleanPayload)
            } else {
                await addStudentRecord(cleanPayload)
            }
            setModalOpen(false)
        } finally {
            setSaving(false)
        }
    }

    const handleExport = () => {
        exportToCsv(
            'edutrack-students.csv',
            ['Admission No', 'Full Name', 'Email', 'Class', 'Gender', 'Guardian Phone', 'Status', 'Enrolled'],
            filteredStudents.map((s) => [
                s.admissionNo || '',
                s.name,
                s.email,
                s.studentClass,
                s.gender || '',
                s.guardianPhone || '',
                s.status || 'Active',
                s.enrollmentDate || '',
            ])
        )
    }

    const viewedProfileStats = useMemo(() => {
        if (!viewingStudent) return null
        const stuResults = results
            .filter((r) => r.studentId === viewingStudent.id)
            .map((r) => {
                const subject = subjects.find((sub) => sub.id === r.subjectId)
                const total = Number(r.ca1) + Number(r.ca2) + Number(r.exam)
                return {
                    ...r,
                    subjectName: subject ? `${subject.code} — ${subject.name}` : 'Unknown Subject',
                    total,
                    ...calculateGrade(total),
                }
            })

        const avg = stuResults.length
            ? Math.round((stuResults.reduce((sum, r) => sum + r.total, 0) / stuResults.length) * 10) / 10
            : null

        let attTotal = 0
        let attPresent = 0
        Object.values(attendance).forEach((dayMap) => {
            const mark = dayMap?.[viewingStudent.id]
            if (mark) {
                attTotal += 1
                if (mark === 'Present' || mark === 'Late') attPresent += 1
            }
        })

        return {
            results: stuResults,
            average: avg,
            attendanceRate: attTotal ? Math.round((attPresent / attTotal) * 100) : null,
            attendanceDays: attTotal,
        }
    }, [viewingStudent, results, subjects, attendance])

    return (
        <div>
            <div className="page-header">
                <div>
                    <h2>Student Directory</h2>
                    <p>
                        Showing {filteredStudents.length} of {students.length} enrolled students •{' '}
                        {apiStatus === 'connected' ? 'Express API Connected' : 'Local Mode (Demo Data)'}
                    </p>
                </div>
                <div className="page-actions">
                    <button type="button" className="btn btn-secondary" onClick={() => syncStudentsWithApi(false)}>
                        <IconRefresh size={15} />
                        Sync API
                    </button>
                    <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={handleExport}
                        disabled={filteredStudents.length === 0}
                    >
                        <IconDownload size={15} />
                        Export CSV
                    </button>
                    <button type="button" className="btn btn-primary" onClick={openAddModal}>
                        <IconPlus size={15} />
                        Register Student
                    </button>
                </div>
            </div>

            {apiStatus === 'connected' && students.length === 0 && (
                <div
                    className="card"
                    style={{
                        marginBottom: '18px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                        flexWrap: 'wrap',
                        borderColor: 'var(--primary-bright)',
                        background: 'var(--primary-soft)',
                    }}
                >
                    <div>
                        <strong>Express Backend Connected (0 records in memory)</strong>
                        <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                            Your backend API is online with an empty in-memory array. Load sample students or register a new one.
                        </div>
                    </div>
                    <button type="button" className="btn btn-primary btn-sm" onClick={seedDemoStudentsToApi}>
                        Load Demo Students to API
                    </button>
                </div>
            )}

            <div className="card">
                <div className="toolbar">
                    <div className="toolbar-group">
                        <div className="input-search">
                            <IconSearch size={15} />
                            <input
                                type="text"
                                placeholder="Search by name, email, or admission no..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>

                        <select
                            className="form-control"
                            value={classFilter}
                            onChange={(e) => setClassFilter(e.target.value)}
                            aria-label="Filter by class"
                        >
                            <option value="All">All Classes</option>
                            {classOptions.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>

                        <select
                            className="form-control"
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            aria-label="Filter by status"
                        >
                            <option value="All">All Statuses</option>
                            <option value="Active">Active</option>
                            <option value="Suspended">Suspended</option>
                            <option value="Graduated">Graduated</option>
                        </select>

                        {hasActiveFilters && (
                            <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
                                Clear Filters
                            </button>
                        )}
                    </div>
                </div>

                {filteredStudents.length > 0 ? (
                    <div className="table-wrap">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th className="sortable" onClick={() => toggleSort('name')}>
                                        Student {sortBy === 'name' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                                    </th>
                                    <th>Admission No</th>
                                    <th className="sortable" onClick={() => toggleSort('studentClass')}>
                                        Class {sortBy === 'studentClass' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                                    </th>
                                    <th>Guardian Phone</th>
                                    <th>Status</th>
                                    <th className="sortable" onClick={() => toggleSort('enrollmentDate')}>
                                        Enrolled {sortBy === 'enrollmentDate' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                                    </th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredStudents.map((student) => (
                                    <tr key={student.id}>
                                        <td>
                                            <div className="table-user">
                                                <Avatar name={student.name} />
                                                <div>
                                                    <div className="table-user-name">{student.name}</div>
                                                    <div className="table-user-sub">{student.email}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td>
                                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12.5px' }}>
                                                {student.admissionNo || `EDU-${student.id}`}
                                            </span>
                                        </td>
                                        <td>
                                            <Badge variant="primary">{student.studentClass}</Badge>
                                        </td>
                                        <td>{student.guardianPhone || '—'}</td>
                                        <td>
                                            <Badge variant={STATUS_BADGE[student.status] || 'neutral'}>
                                                {student.status || 'Active'}
                                            </Badge>
                                        </td>
                                        <td>{student.enrollmentDate || '—'}</td>
                                        <td>
                                            <div className="row-actions">
                                                <button
                                                    type="button"
                                                    className="btn btn-ghost btn-sm"
                                                    onClick={() => setViewingStudent(student)}
                                                    title="View academic profile"
                                                    aria-label={`View profile for ${student.name}`}
                                                >
                                                    <IconEye />
                                                    View
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn btn-secondary btn-sm"
                                                    onClick={() => openEditModal(student)}
                                                    title="Edit student record"
                                                    aria-label={`Edit ${student.name}`}
                                                >
                                                    <IconEdit />
                                                    Edit
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn btn-danger btn-sm"
                                                    onClick={() => setDeletingStudent(student)}
                                                    title="Delete student record"
                                                    aria-label={`Delete ${student.name}`}
                                                >
                                                    <IconTrash />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <EmptyState
                        icon={<IconStudents size={36} />}
                        title={students.length === 0 ? 'No students registered yet' : 'No matching students found'}
                        description={
                            students.length === 0
                                ? 'Get started by registering your first student in EduTrack.'
                                : 'No student records match your current search or filter selection.'
                        }
                        action={
                            <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                {hasActiveFilters && (
                                    <button type="button" className="btn btn-secondary" onClick={clearFilters}>
                                        Clear Filters
                                    </button>
                                )}
                                <button type="button" className="btn btn-primary" onClick={openAddModal}>
                                    <IconPlus size={15} />
                                    Register Student
                                </button>
                            </div>
                        }
                    />
                )}
            </div>

            {/* Add / Edit Modal */}
            <Modal
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                title={editingStudent ? 'Edit Student Record' : 'Register New Student'}
                footer={
                    <>
                        <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                            Cancel
                        </button>
                        <button type="submit" form="student-form" className="btn btn-primary" disabled={saving}>
                            {saving ? 'Saving...' : editingStudent ? 'Save Changes' : 'Register Student'}
                        </button>
                    </>
                }
            >
                <form id="student-form" onSubmit={handleSubmit} className="form-grid" noValidate>
                    <div className="form-field full">
                        <label htmlFor="stu-name">Full Name *</label>
                        <input
                            id="stu-name"
                            className={`form-control ${formErrors.name ? 'input-error' : ''}`}
                            type="text"
                            placeholder="e.g. Zainab Abdullahi"
                            value={form.name}
                            onChange={(e) => updateField('name', e.target.value)}
                            aria-invalid={Boolean(formErrors.name)}
                        />
                        {formErrors.name && <span className="form-error">{formErrors.name}</span>}
                    </div>

                    <div className="form-field full">
                        <label htmlFor="stu-email">Email Address *</label>
                        <input
                            id="stu-email"
                            className={`form-control ${formErrors.email ? 'input-error' : ''}`}
                            type="email"
                            placeholder="student@edutrack.edu"
                            value={form.email}
                            onChange={(e) => updateField('email', e.target.value)}
                            aria-invalid={Boolean(formErrors.email)}
                        />
                        {formErrors.email && <span className="form-error">{formErrors.email}</span>}
                    </div>

                    <div className="form-field">
                        <label htmlFor="stu-class">Class *</label>
                        <select
                            id="stu-class"
                            className={`form-control ${formErrors.studentClass ? 'input-error' : ''}`}
                            value={form.studentClass}
                            onChange={(e) => updateField('studentClass', e.target.value)}
                            aria-invalid={Boolean(formErrors.studentClass)}
                        >
                            {classOptions.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>
                        {formErrors.studentClass && <span className="form-error">{formErrors.studentClass}</span>}
                    </div>

                    <div className="form-field">
                        <label htmlFor="stu-gender">Gender</label>
                        <select
                            id="stu-gender"
                            className="form-control"
                            value={form.gender}
                            onChange={(e) => updateField('gender', e.target.value)}
                        >
                            <option value="Female">Female</option>
                            <option value="Male">Male</option>
                            <option value="Unspecified">Unspecified</option>
                        </select>
                    </div>

                    <div className="form-field">
                        <label htmlFor="stu-phone">Guardian Phone</label>
                        <input
                            id="stu-phone"
                            className={`form-control ${formErrors.guardianPhone ? 'input-error' : ''}`}
                            type="tel"
                            placeholder="+234 800 000 0000"
                            value={form.guardianPhone}
                            onChange={(e) => updateField('guardianPhone', e.target.value)}
                            aria-invalid={Boolean(formErrors.guardianPhone)}
                        />
                        {formErrors.guardianPhone && <span className="form-error">{formErrors.guardianPhone}</span>}
                    </div>

                    <div className="form-field">
                        <label htmlFor="stu-status">Enrollment Status</label>
                        <select
                            id="stu-status"
                            className="form-control"
                            value={form.status}
                            onChange={(e) => updateField('status', e.target.value)}
                        >
                            <option value="Active">Active</option>
                            <option value="Suspended">Suspended</option>
                            <option value="Graduated">Graduated</option>
                        </select>
                    </div>

                    <div className="form-field full">
                        <label htmlFor="stu-date">Enrollment Date *</label>
                        <input
                            id="stu-date"
                            className={`form-control ${formErrors.enrollmentDate ? 'input-error' : ''}`}
                            type="date"
                            value={form.enrollmentDate}
                            onChange={(e) => updateField('enrollmentDate', e.target.value)}
                            aria-invalid={Boolean(formErrors.enrollmentDate)}
                        />
                        {formErrors.enrollmentDate && (
                            <span className="form-error">{formErrors.enrollmentDate}</span>
                        )}
                    </div>
                </form>
            </Modal>

            {/* Student Profile Modal */}
            <Modal
                isOpen={Boolean(viewingStudent)}
                onClose={() => setViewingStudent(null)}
                title="Student Academic Profile"
                size="lg"
                footer={
                    <button type="button" className="btn btn-secondary" onClick={() => setViewingStudent(null)}>
                        Close
                    </button>
                }
            >
                {viewingStudent && viewedProfileStats && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                            <Avatar name={viewingStudent.name} size="lg" />
                            <div style={{ flex: 1 }}>
                                <h3 style={{ fontSize: '18px' }}>{viewingStudent.name}</h3>
                                <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
                                    {viewingStudent.admissionNo} • {viewingStudent.email}
                                </p>
                            </div>
                            <Badge variant={STATUS_BADGE[viewingStudent.status] || 'neutral'}>
                                {viewingStudent.status}
                            </Badge>
                        </div>

                        <div className="stats-grid" style={{ marginBottom: 0 }}>
                            <div className="card" style={{ padding: '14px' }}>
                                <div className="stat-label">Class</div>
                                <div style={{ fontSize: '18px', fontWeight: 700, marginTop: '4px' }}>
                                    {viewingStudent.studentClass}
                                </div>
                            </div>
                            <div className="card" style={{ padding: '14px' }}>
                                <div className="stat-label">Average Score</div>
                                <div style={{ fontSize: '18px', fontWeight: 700, marginTop: '4px' }}>
                                    {viewedProfileStats.average !== null ? `${viewedProfileStats.average}%` : 'N/A'}
                                </div>
                            </div>
                            <div className="card" style={{ padding: '14px' }}>
                                <div className="stat-label">Attendance</div>
                                <div style={{ fontSize: '18px', fontWeight: 700, marginTop: '4px' }}>
                                    {viewedProfileStats.attendanceRate !== null
                                        ? `${viewedProfileStats.attendanceRate}% (${viewedProfileStats.attendanceDays}d)`
                                        : 'No logs'}
                                </div>
                            </div>
                        </div>

                        <div>
                            <h4 style={{ marginBottom: '10px', fontSize: '14px' }}>Recorded Subject Results</h4>
                            {viewedProfileStats.results.length ? (
                                <div className="table-wrap">
                                    <table className="data-table" style={{ minWidth: '480px' }}>
                                        <thead>
                                            <tr>
                                                <th>Subject</th>
                                                <th>Term</th>
                                                <th>CA1 (20)</th>
                                                <th>CA2 (20)</th>
                                                <th>Exam (60)</th>
                                                <th>Total</th>
                                                <th>Grade</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {viewedProfileStats.results.map((r) => (
                                                <tr key={r.id}>
                                                    <td>{r.subjectName}</td>
                                                    <td>{r.term}</td>
                                                    <td>{r.ca1}</td>
                                                    <td>{r.ca2}</td>
                                                    <td>{r.exam}</td>
                                                    <td>
                                                        <strong>{r.total}</strong>
                                                    </td>
                                                    <td>
                                                        <Badge variant={r.badge}>
                                                            {r.grade} ({r.remark})
                                                        </Badge>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                                    No results recorded for this student yet.
                                </p>
                            )}
                        </div>
                    </div>
                )}
            </Modal>

            <ConfirmDialog
                isOpen={Boolean(deletingStudent)}
                onClose={() => setDeletingStudent(null)}
                onConfirm={() => deletingStudent && deleteStudentRecord(deletingStudent)}
                title="Delete Student"
                message={
                    deletingStudent
                        ? `Are you sure you want to remove ${deletingStudent.name} (${deletingStudent.studentClass}) and their gradebook entries?`
                        : ''
                }
            />
        </div>
    )
}
