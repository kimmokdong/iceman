"""동화 마을의 집 다섯 채를 Blender 원본과 GLB로 함께 제작한다."""
import bpy
import math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parent
out = root / "public" / "assets"
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
palette = {}
def paint(obj, name, rgb):
    if name not in palette:
        mat = bpy.data.materials.new(name)
        mat.diffuse_color = (*rgb, 1)
        mat.use_nodes = True
        mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = (*rgb, 1)
        palette[name] = mat
    obj.data.materials.append(palette[name])
    obj.name = name
    pieces.append(obj)
    return obj

def box(name, pos, size, rgb, bevel=0.06):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
    obj = bpy.context.object
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = obj.modifiers.new("둥근 모서리", "BEVEL")
        mod.width, mod.segments = bevel, 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
        obj.modifiers.new("면 법선", "WEIGHTED_NORMAL")
    return paint(obj, name, rgb)

def roof(w, d, h, z, thick, name, color):
    verts, faces = [], []
    for level in range(2):
        for j in range(5):
            y = (j/4-.5)*d
            for i in range(13):
                x = i/6-1
                height = h*(1-abs(x)**0.7) + .24*(j/2-1)**2 + .12*x
                verts.append((x*w/2, y, z+height+level*thick))
    for k in range(2):
        for j in range(4):
            for i in range(12):
                a = k*65+j*13+i
                face = (a,a+1,a+14,a+13)
                faces.append(face if k else face[::-1])
    ring = [*range(13),25,38,51,*range(64,51,-1),39,26,13]
    for i,a in enumerate(ring):
        b = ring[(i+1)%len(ring)]
        faces.append((a,b,b+65,a+65))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    paint(obj,name,color)

wood=(.17,.068,.056)
snow=(.91,.94,1)
gold=(1,.57,.13)
for k,wall in enumerate([(.55,.18,.14),(.18,.40,.38),(.59,.34,.15),(.35,.24,.44),(.31,.42,.55)]):
    pieces=[]
    w,d,h=3.3+k%3*.55,3.2+.35*(k%2),2.7+k%2*.85
    box("벽"+str(k),(0,0,h/2),(w,d,h),wall,.14)
    box("기단",(0,0,.19),(w+.22,d+.22,.38),wood)
    roof(w+.8,d+.85,2+k*.22,h-.14,.23,"처마",wood)
    roof(w+1,d+.98,2+k*.22,h+.04,.28,"지붕눈",snow)
    for front in [-1,1]:
        y=front*(d/2-.07)
        vs=[(-w/2,y,h-.2),(w/2,y,h-.2),(0,y,h+1.85+k*.22)]
        mesh=bpy.data.meshes.new("박공")
        mesh.from_pydata(vs,[],[(0,1,2) if front<0 else (2,1,0)])
        obj=bpy.data.objects.new("박공",mesh)
        bpy.context.collection.objects.link(obj)
        paint(obj,"벽"+str(k),wall)
        box("박공들보",(0,y+front*.04,h+.66),(.15,.14,1.65),wood)
        box("다락창",(0,y+front*.14,h+.72),(.5,.14,.6),gold,.17)
    if k in (1,3):
        tx,ty=w*.44,-d*.34
        bpy.ops.mesh.primitive_cylinder_add(vertices=10,radius=.79,depth=h+1.5,location=(tx,ty,(h+1.5)/2))
        paint(bpy.context.object,"벽"+str(k),wall)
        bpy.ops.mesh.primitive_cone_add(vertices=10,radius1=1.09,depth=2.08,location=(tx,ty,h+2.46))
        paint(bpy.context.object,"첨탑",(.17,.25,.32))
        bpy.ops.mesh.primitive_cone_add(vertices=10,radius1=.89,depth=1.72,location=(tx,ty,h+2.72))
        paint(bpy.context.object,"지붕눈",snow)
    for sign in [-1,1]:
        y=sign*(d/2+.025)
        box("층들보",(0,y,h-.21),(w+.12,.18,.17),wood)
        for side in [-1,1]:
            brace=box("사선들보",(side*w*.35,y+sign*.045,h-.65),(.11,.14,1.05),wood,.025)
            brace.rotation_euler.y=side*.61
        bpy.ops.mesh.primitive_torus_add(major_segments=16,minor_segments=6,location=(0,y+sign*.19,2.14),rotation=(math.pi/2,0,0),major_radius=.25,minor_radius=.092)
        paint(bpy.context.object,"리스",(.036,.19,.085))
        box("리스리본",(0,y+sign*.23,1.94),(.27,.09,.13),(.55,.022,.046),.035)
        for x in [-w*.31,w*.31]:
            box("창틀",(x,y,1.55),(.85,.18,1.22),wood)
            box("창빛",(x,y+sign*.10,1.55),(.65,.08,.93),gold)
            box("창살",(x,y+sign*.15,1.55),(.07,.08,.95),wood)
            box("창살",(x,y+sign*.15,1.6),(.69,.08,.07),wood)
            box("창턱눈",(x,y+sign*.17,.98),(1,.33,.16),snow)
        box("문",(0,y,1),(.83,.25,2),wood,.15)
        box("문장식",(0,y+sign*.14,1.3),(.45,.05,.52),gold,.09)
    for x in [-1,1]:
        for y in [-1,1]:
            box("들보",(x*(w/2-.08),y*(d/2-.08),h/2),(.22,.22,h),wood)
        box("옆창",(x*w/2,0,1.6),(.16,1.18,1.12),wood)
        box("창빛",(x*(w/2+.1),0,1.6),(.08,.94,.84),gold)
    box("굴뚝",(w*.27,.65,h+1.3),(.63,.66,2.35),wood)
    box("굴뚝눈",(w*.27,.65,h+2.47),(.83,.85,.22),snow)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in pieces: obj.select_set(True)
    bpy.context.view_layer.objects.active=pieces[0]
    bpy.ops.object.join()
    obj=bpy.context.object
    bpy.context.scene.cursor.location=(0,0,0)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    obj.name="Chalet_"+str(k)
    # 정점 주위 반구를 샘플링해 처마와 창턱 아래의 차폐를 굽는다.
    mesh=obj.data
    tree=BVHTree.FromPolygons([v.co for v in mesh.vertices],[p.vertices[:] for p in mesh.polygons])
    attr=mesh.color_attributes.new(name="BakedLight",type="FLOAT_COLOR",domain="POINT")
    sun=Vector((-.48,-.36,.91)).normalized()
    for v in mesh.vertices:
        n=v.normal.normalized()
        origin=v.co+n*.012
        tangent=n.cross(Vector((0,0,1)) if abs(n.z)<.9 else Vector((0,1,0))).normalized()
        bitangent=n.cross(tangent)
        clear=0
        for sample in range(8):
            z=(sample+.5)/8
            a=sample*2.399963
            direction=n*z+(tangent*math.cos(a)+bitangent*math.sin(a))*math.sqrt(1-z*z)
            clear+=tree.ray_cast(origin,direction,1.0)[0] is None
        direct=max(0,n.dot(sun)) if tree.ray_cast(origin,sun,8)[0] is None else 0
        attr.data[v.index].color=(clear/8,.35+.65*direct,1,1)
    mesh.color_attributes.active_color=attr
    bpy.ops.export_scene.gltf(filepath=str(out/f"chalet-{k}.glb"),use_selection=True,export_format="GLB",export_vertex_color="ACTIVE")
    obj.location.x=k*6
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/"Village.blend"))
