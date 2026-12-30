use serde::{Serialize, Deserialize};
use std::fs;
use std::path::PathBuf;
use tauri::command;

use crate::config::get_instances_dir;
use crate::logs::launcher_log;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ServerEntry {
    pub name: String,
    pub ip: String,
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub accept_textures: bool,
}

#[allow(dead_code)]
enum NbtTag {
    End,
    Byte(i8),
    Short(i16),
    Int(i32),
    Long(i64),
    Float(f32),
    Double(f64),
    ByteArray(Vec<u8>),
    String(String),
    List(u8, Vec<NbtTag>),
    Compound(Vec<(String, NbtTag)>),
    IntArray(Vec<i32>),
    LongArray(Vec<i64>),
}

impl NbtTag {
    fn type_id(&self) -> u8 {
        match self {
            NbtTag::End => 0,
            NbtTag::Byte(_) => 1,
            NbtTag::Short(_) => 2,
            NbtTag::Int(_) => 3,
            NbtTag::Long(_) => 4,
            NbtTag::Float(_) => 5,
            NbtTag::Double(_) => 6,
            NbtTag::ByteArray(_) => 7,
            NbtTag::String(_) => 8,
            NbtTag::List(_, _) => 9,
            NbtTag::Compound(_) => 10,
            NbtTag::IntArray(_) => 11,
            NbtTag::LongArray(_) => 12,
        }
    }
}

struct NbtReader<'a> {
    data: &'a [u8],
    pos: usize,
}

impl<'a> NbtReader<'a> {
    fn new(data: &'a [u8]) -> Self { Self { data, pos: 0 } }
    fn read_u8(&mut self) -> Result<u8, String> {
        if self.pos >= self.data.len() { return Err("EOF".into()); }
        let b = self.data[self.pos]; self.pos += 1; Ok(b)
    }
    fn read_bytes(&mut self, len: usize) -> Result<&'a [u8], String> {
        if self.pos + len > self.data.len() { return Err("EOF".into()); }
        let b = &self.data[self.pos..self.pos + len]; self.pos += len; Ok(b)
    }
    fn read_string(&mut self) -> Result<String, String> {
        let hi = self.read_u8()?;
        let lo = self.read_u8()?;
        let len = u16::from_be_bytes([hi, lo]) as usize;
        let bytes = self.read_bytes(len)?;
        String::from_utf8(bytes.to_vec()).map_err(|e| e.to_string())
    }
    fn read_tag(&mut self, tag_type: u8) -> Result<NbtTag, String> {
        match tag_type {
            1 => Ok(NbtTag::Byte(self.read_u8()? as i8)),
            2 => Ok(NbtTag::Short(i16::from_be_bytes([self.read_u8()?, self.read_u8()?]))),
            3 => Ok(NbtTag::Int(i32::from_be_bytes([self.read_u8()?, self.read_u8()?, self.read_u8()?, self.read_u8()?]))),
            4 => Ok(NbtTag::Long(i64::from_be_bytes([
                self.read_u8()?, self.read_u8()?, self.read_u8()?, self.read_u8()?,
                self.read_u8()?, self.read_u8()?, self.read_u8()?, self.read_u8()?
            ]))),
            5 => Ok(NbtTag::Float(f32::from_be_bytes([self.read_u8()?, self.read_u8()?, self.read_u8()?, self.read_u8()?]))),
            6 => Ok(NbtTag::Double(f64::from_be_bytes([
                self.read_u8()?, self.read_u8()?, self.read_u8()?, self.read_u8()?,
                self.read_u8()?, self.read_u8()?, self.read_u8()?, self.read_u8()?
            ]))),
            7 => {
                let len = i32::from_be_bytes([self.read_u8()?, self.read_u8()?, self.read_u8()?, self.read_u8()?]) as usize;
                let bytes = self.read_bytes(len)?.to_vec();
                Ok(NbtTag::ByteArray(bytes))
            }
            8 => Ok(NbtTag::String(self.read_string()?)),
            9 => {
                let elem_type = self.read_u8()?;
                let len = i32::from_be_bytes([self.read_u8()?, self.read_u8()?, self.read_u8()?, self.read_u8()?]) as usize;
                let mut items = Vec::with_capacity(len);
                for _ in 0..len { items.push(self.read_tag(elem_type)?); }
                Ok(NbtTag::List(elem_type, items))
            }
            10 => {
                let mut items = Vec::new();
                loop {
                    let tag_type = self.read_u8()?;
                    if tag_type == 0 { break; }
                    let name = self.read_string()?;
                    let tag = self.read_tag(tag_type)?;
                    items.push((name, tag));
                }
                Ok(NbtTag::Compound(items))
            }
            11 => {
                let len = i32::from_be_bytes([self.read_u8()?, self.read_u8()?, self.read_u8()?, self.read_u8()?]) as usize;
                let mut arr = Vec::with_capacity(len);
                for _ in 0..len { arr.push(i32::from_be_bytes([self.read_u8()?, self.read_u8()?, self.read_u8()?, self.read_u8()?])); }
                Ok(NbtTag::IntArray(arr))
            }
            12 => {
                let len = i32::from_be_bytes([self.read_u8()?, self.read_u8()?, self.read_u8()?, self.read_u8()?]) as usize;
                let mut arr = Vec::with_capacity(len);
                for _ in 0..len {
                    arr.push(i64::from_be_bytes([
                        self.read_u8()?, self.read_u8()?, self.read_u8()?, self.read_u8()?,
                        self.read_u8()?, self.read_u8()?, self.read_u8()?, self.read_u8()?
                    ]));
                }
                Ok(NbtTag::LongArray(arr))
            }
            _ => Err(format!("Unknown tag type {}", tag_type)),
        }
    }
}

fn write_string(buf: &mut Vec<u8>, s: &str) {
    let b = s.as_bytes();
    buf.extend_from_slice(&(b.len() as u16).to_be_bytes());
    buf.extend_from_slice(b);
}

fn write_tag(buf: &mut Vec<u8>, tag: &NbtTag) {
    match tag {
        NbtTag::End => {}
        NbtTag::Byte(v) => buf.push(*v as u8),
        NbtTag::Short(v) => buf.extend_from_slice(&v.to_be_bytes()),
        NbtTag::Int(v) => buf.extend_from_slice(&v.to_be_bytes()),
        NbtTag::Long(v) => buf.extend_from_slice(&v.to_be_bytes()),
        NbtTag::Float(v) => buf.extend_from_slice(&v.to_be_bytes()),
        NbtTag::Double(v) => buf.extend_from_slice(&v.to_be_bytes()),
        NbtTag::ByteArray(v) => {
            buf.extend_from_slice(&(v.len() as i32).to_be_bytes());
            buf.extend_from_slice(v);
        }
        NbtTag::String(s) => write_string(buf, s),
        NbtTag::List(elem_type, items) => {
            buf.push(*elem_type);
            buf.extend_from_slice(&(items.len() as i32).to_be_bytes());
            for item in items { write_tag(buf, item); }
        }
        NbtTag::Compound(items) => {
            for (name, item) in items {
                buf.push(item.type_id());
                write_string(buf, name);
                write_tag(buf, item);
            }
            buf.push(0);
        }
        NbtTag::IntArray(arr) => {
            buf.extend_from_slice(&(arr.len() as i32).to_be_bytes());
            for v in arr { buf.extend_from_slice(&v.to_be_bytes()); }
        }
        NbtTag::LongArray(arr) => {
            buf.extend_from_slice(&(arr.len() as i32).to_be_bytes());
            for v in arr { buf.extend_from_slice(&v.to_be_bytes()); }
        }
    }
}

fn parse_servers_dat(data: &[u8]) -> Result<Vec<ServerEntry>, String> {
    let mut reader = NbtReader::new(data);
    let tag_type = reader.read_u8()?;
    if tag_type != 10 { return Err("Root tag is not Compound".into()); }
    let _root_name = reader.read_string()?;
    let root_tag = reader.read_tag(10)?;

    let mut servers = Vec::new();
    if let NbtTag::Compound(items) = root_tag {
        for (name, tag) in items {
            if name == "servers" {
                if let NbtTag::List(10, list) = tag {
                    for server_tag in list {
                        if let NbtTag::Compound(server_items) = server_tag {
                            let mut entry = ServerEntry { name: String::new(), ip: String::new(), icon: None, accept_textures: false };
                            for (k, v) in server_items {
                                match k.as_str() {
                                    "name" => if let NbtTag::String(s) = v { entry.name = s; },
                                    "ip" => if let NbtTag::String(s) = v { entry.ip = s; },
                                    "icon" => if let NbtTag::String(s) = v { entry.icon = Some(s); },
                                    "acceptTextures" => if let NbtTag::Byte(b) = v { entry.accept_textures = b != 0; },
                                    _ => {}
                                }
                            }
                            if !entry.name.is_empty() || !entry.ip.is_empty() {
                                servers.push(entry);
                            }
                        }
                    }
                }
            }
        }
    }
    Ok(servers)
}

fn write_servers_dat(servers: &[ServerEntry]) -> Result<Vec<u8>, String> {
    let mut server_tags = Vec::new();
    for s in servers {
        let mut entry = Vec::new();
        entry.push(("name".to_string(), NbtTag::String(s.name.clone())));
        entry.push(("ip".to_string(), NbtTag::String(s.ip.clone())));
        if let Some(icon) = &s.icon {
            entry.push(("icon".to_string(), NbtTag::String(icon.clone())));
        }
        entry.push(("acceptTextures".to_string(), NbtTag::Byte(if s.accept_textures { 1 } else { 0 })));
        server_tags.push(NbtTag::Compound(entry));
    }

    let root_items = vec![
        ("servers".to_string(), NbtTag::List(10, server_tags)),
    ];

    let root_tag = NbtTag::Compound(root_items);
    let mut buf = Vec::new();
    buf.push(10);
    write_string(&mut buf, "");
    write_tag(&mut buf, &root_tag);
    Ok(buf)
}

#[command]
pub fn get_servers(instance_id: Option<String>) -> Result<Vec<ServerEntry>, String> {
    let path = match instance_id {
        Some(id) => get_instances_dir().join(id).join("servers.dat"),
        None => PathBuf::from(std::env::var("APPDATA").unwrap_or_default()).join(".minecraft").join("servers.dat"),
    };

    if !path.exists() {
        return Ok(Vec::new());
    }

    let data = fs::read(&path).map_err(|e| e.to_string())?;
    parse_servers_dat(&data)
}

#[command]
pub fn save_servers(instance_id: Option<String>, servers: Vec<ServerEntry>) -> Result<(), String> {
    let path = match instance_id {
        Some(id) => get_instances_dir().join(id).join("servers.dat"),
        None => PathBuf::from(std::env::var("APPDATA").unwrap_or_default()).join(".minecraft").join("servers.dat"),
    };

    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }

    let data = write_servers_dat(&servers)?;
    fs::write(&path, data).map_err(|e| e.to_string())?;
    launcher_log(&format!("[NBT] Сохранено серверов: {}", servers.len()));
    Ok(())
}